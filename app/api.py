"""API مدیریتی برای اپ دسکتاپ (FastAPI). فقط وقتی فعال می‌شود که API_TOKEN (حداقل ۲۴ نویسه) تنظیم شده باشد.

هر عملیات حساس (اخطار، سکوت، بن، تکلیف) از همان توابع ربات اجرا و در audit_log ثبت می‌شود.
"""
import asyncio
import hmac
import logging
import os
from datetime import datetime, timedelta, timezone

import uvicorn
from aiogram import Bot
from aiogram.exceptions import TelegramAPIError
from fastapi import Depends, FastAPI, Header, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import func, select

from app import db, moderation
from app import schedule as sched_mod
from app.features import assignment_text, now_local
from app.models import Assignment, AuditLog, Chat, ClassSlot, Member
from app.services import audit
from app.shop import ConfigOrder
from app.utils import jparse, utcnow

log = logging.getLogger(__name__)
ACTOR = "پنل دسکتاپ"
MIN_TOKEN = 24


def _iso(dt):
    return dt.replace(tzinfo=timezone.utc).isoformat() if dt else None


def build_app(bot: Bot, token: str) -> FastAPI:
    app = FastAPI(title="ClassBot API", docs_url=None, redoc_url=None, openapi_url=None)

    async def auth(authorization: str = Header(default="")):
        given = authorization.removeprefix("Bearer ").strip()
        if not hmac.compare_digest(given.encode(), token.encode()):
            raise HTTPException(401, "توکن نادرست است")

    async def session():
        async with db.Session() as s:
            yield s

    api = Depends(auth)

    async def need_chat(s, chat_id: int) -> Chat:
        chat = await s.get(Chat, chat_id)
        if chat is None:
            raise HTTPException(404, "گروه پیدا نشد")
        return chat

    @app.get("/api/ping", dependencies=[api])
    async def ping():
        me = await bot.me()
        return {"ok": True, "bot": me.username}

    @app.get("/api/chats", dependencies=[api])
    async def chats(s=Depends(session)):
        counts = dict((await s.execute(select(Member.chat_id, func.count()).group_by(Member.chat_id))).all())
        rows = (await s.scalars(select(Chat).order_by(Chat.title))).all()
        return [{"id": c.id, "title": c.title, "members": counts.get(c.id, 0),
                 "sleeping": bool(c.sleep_until and c.sleep_until > utcnow())} for c in rows]

    @app.get("/api/stats", dependencies=[api])
    async def stats(chat_id: int, s=Depends(session)):
        await need_chat(s, chat_id)
        now = utcnow()

        async def count(*where):
            return await s.scalar(select(func.count()).select_from(Member).where(Member.chat_id == chat_id, *where)) or 0

        return {
            "members": await count(Member.banned.is_(False)),
            "banned": await count(Member.banned.is_(True)),
            "muted": await count(Member.muted_until > now),
            "active_week": await count(Member.last_seen > now - timedelta(days=7)),
            "messages": await s.scalar(select(func.coalesce(func.sum(Member.messages), 0)).where(Member.chat_id == chat_id)),
            "assignments_open": await s.scalar(select(func.count()).select_from(Assignment).where(
                Assignment.chat_id == chat_id, Assignment.due_at > now)) or 0,
            "orders_pending": await s.scalar(select(func.count()).select_from(ConfigOrder).where(
                ConfigOrder.acked.is_(False))) or 0,
        }

    @app.get("/api/schedule/today", dependencies=[api])
    async def schedule_today(chat_id: int, s=Depends(session)):
        slots = (await s.scalars(select(ClassSlot).where(ClassSlot.chat_id == chat_id))).all()
        now = now_local().replace(tzinfo=None)
        items = sched_mod.today_items(slots, now)
        return {"day": sched_mod.DAYS[sched_mod.weekday_of(now)], "date": sched_mod.jalali_str(now),
                "items": [{"title": x.title, "place": x.place, "teacher": x.teacher,
                           "period": sched_mod.period_label(x), "time": sched_mod.period_time(x)} for x in items]}

    # ---------- اعضا ----------
    @app.get("/api/members", dependencies=[api])
    async def members(chat_id: int, q: str = "", limit: int = 100, offset: int = 0, s=Depends(session)):
        limit = max(1, min(limit, 300))
        query = select(Member).where(Member.chat_id == chat_id)
        if q.strip():
            like = f"%{q.strip().lstrip('@')}%"
            query = query.where(Member.full_name.ilike(like) | Member.username.ilike(like))
        query = query.order_by(Member.messages.desc(), Member.id).offset(max(offset, 0)).limit(limit)
        now = utcnow()
        return [{"user_id": m.user_id, "name": m.full_name, "username": m.username, "role": m.role,
                 "title": m.title, "messages": m.messages, "warns": m.warns, "strikes": m.strikes,
                 "banned": bool(m.banned), "muted": bool(m.muted_until and m.muted_until > now),
                 "muted_until": _iso(m.muted_until), "last_seen": _iso(m.last_seen)}
                for m in (await s.scalars(query)).all()]

    class MemberAction(BaseModel):
        chat_id: int
        user_id: int
        action: str = Field(pattern="^(warn|clear_warns|mute|unmute|ban|unban)$")
        minutes: int = Field(default=60, ge=1, le=60 * 24 * 30)
        reason: str = Field(default="", max_length=200)

    @app.post("/api/members/action", dependencies=[api])
    async def member_action(body: MemberAction, s=Depends(session)):
        chat = await need_chat(s, body.chat_id)
        m = await s.scalar(select(Member).where(Member.chat_id == body.chat_id, Member.user_id == body.user_id))
        if m is None:
            raise HTTPException(404, "عضو پیدا نشد")
        if m.role in ("teacher", "assistant") and body.action in ("warn", "mute", "ban"):
            raise HTTPException(403, "روی استاد یا دستیار نمی‌شود این کار را انجام داد")
        a, reason = body.action, body.reason.strip() or "از طریق پنل دسکتاپ"
        try:
            if a == "warn":
                message = await moderation.add_warn(bot, s, chat, m, 0, ACTOR, reason)
            elif a == "clear_warns":
                m.warns = 0
                await audit(s, chat.id, 0, ACTOR, "clear_warns", m.user_id)
                message = "اخطارها پاک شد."
            elif a == "mute":
                await moderation.restrict(bot, chat.id, m.user_id, body.minutes)
                m.muted_until = utcnow() + timedelta(minutes=body.minutes)
                await audit(s, chat.id, 0, ACTOR, "mute", m.user_id, f"{body.minutes} دقیقه")
                message = f"{body.minutes} دقیقه سکوت شد."
            elif a == "unmute":
                await moderation.unrestrict(bot, chat.id, m.user_id)
                m.muted_until = None
                await audit(s, chat.id, 0, ACTOR, "unmute", m.user_id)
                message = "سکوت برداشته شد."
            elif a == "ban":
                await moderation.ban(bot, chat.id, m.user_id)
                m.banned, m.muted_until = True, None
                await audit(s, chat.id, 0, ACTOR, "ban", m.user_id, reason)
                message = "کاربر بن شد."
            else:
                await moderation.unban(bot, chat.id, m.user_id)
                m.banned, m.warns, m.strikes = False, 0, 0
                await audit(s, chat.id, 0, ACTOR, "unban", m.user_id)
                message = "بن برداشته شد."
        except TelegramAPIError as e:
            raise HTTPException(502, f"تلگرام درخواست را نپذیرفت: {e}") from e
        await s.commit()
        return {"ok": True, "message": message}

    # ---------- تکالیف ----------
    @app.get("/api/assignments", dependencies=[api])
    async def assignments(chat_id: int, s=Depends(session)):
        rows = (await s.scalars(select(Assignment).where(Assignment.chat_id == chat_id)
                                .order_by(Assignment.due_at.desc()).limit(100))).all()
        now = utcnow()
        return [{"id": a.id, "title": a.title, "due_at": _iso(a.due_at), "open": a.due_at > now} for a in rows]

    class NewAssignment(BaseModel):
        chat_id: int
        title: str = Field(min_length=2, max_length=200)
        due: str = Field(description="تاریخ شمسی مثل 1405/10/05 18:00")
        announce: bool = True

    @app.post("/api/assignments", dependencies=[api])
    async def add_assignment(body: NewAssignment, s=Depends(session)):
        await need_chat(s, body.chat_id)
        due = jparse(body.due)
        if due is None:
            raise HTTPException(422, "فرمت تاریخ درست نیست؛ مثل 1405/10/05 18:00 بنویسید")
        if due <= utcnow():
            raise HTTPException(422, "مهلت باید در آینده باشد")
        a = Assignment(chat_id=body.chat_id, title=body.title.strip(), due_at=due, created_by=0)
        s.add(a)
        await audit(s, body.chat_id, 0, ACTOR, "assignment_add", None, a.title)
        await s.commit()
        sent = False
        if body.announce:
            try:
                await bot.send_message(body.chat_id, assignment_text(a.title, due - utcnow()))
                sent = True
            except TelegramAPIError as e:
                log.warning("announce failed: %s", e)
        return {"id": a.id, "announced": sent}

    @app.delete("/api/assignments/{aid}", dependencies=[api])
    async def del_assignment(aid: int, s=Depends(session)):
        a = await s.get(Assignment, aid)
        if a is None:
            raise HTTPException(404, "تکلیف پیدا نشد")
        await audit(s, a.chat_id, 0, ACTOR, "assignment_del", None, a.title)
        await s.delete(a)
        await s.commit()
        return {"ok": True}

    # ---------- سفارش‌ها و لاگ ----------
    @app.get("/api/orders", dependencies=[api])
    async def orders(s=Depends(session)):
        rows = (await s.scalars(select(ConfigOrder).order_by(ConfigOrder.id.desc()).limit(100))).all()
        return [{"id": o.id, "name": o.name, "gb": o.gb, "coins": o.coins, "user": o.user_name,
                 "username": o.username, "chat": o.chat_title, "acked": o.acked, "delivered": o.delivered,
                 "created_at": _iso(o.created_at)} for o in rows]

    @app.get("/api/audit", dependencies=[api])
    async def audit_log(chat_id: int, limit: int = 100, s=Depends(session)):
        rows = (await s.scalars(select(AuditLog).where(AuditLog.chat_id == chat_id)
                                .order_by(AuditLog.id.desc()).limit(max(1, min(limit, 300))))).all()
        return [{"id": r.id, "actor": r.actor_name, "action": r.action, "target_id": r.target_id,
                 "details": r.details, "at": _iso(r.created_at)} for r in rows]

    return app


def start(bot: Bot):
    """سرور API را در همان event loop ربات اجرا می‌کند؛ بدون API_TOKEN معتبر None برمی‌گرداند."""
    token = os.getenv("API_TOKEN", "").strip()
    if not token:
        return None
    if len(token) < MIN_TOKEN:
        log.error("API_TOKEN کوتاه است (حداقل %d نویسه)؛ API غیرفعال ماند.", MIN_TOKEN)
        return None
    port = int(os.getenv("PORT") or os.getenv("API_PORT") or 8080)
    server = uvicorn.Server(uvicorn.Config(build_app(bot, token), host="0.0.0.0", port=port, log_level="warning"))
    server.install_signal_handlers = lambda: None
    log.info("API روی پورت %d فعال شد", port)
    return asyncio.create_task(server.serve())
