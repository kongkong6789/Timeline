import hashlib
import json
import re
import secrets
from datetime import timedelta

from django.contrib.auth.hashers import check_password, make_password
from django.db import transaction
from django.http import JsonResponse
from django.utils import timezone
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_http_methods

from .models import Account, LoginSession, Workspace

COOKIE = "timeline_session"
SESSION_DAYS = 14
USERNAME = re.compile(r"^[A-Za-z0-9_\u4e00-\u9fff]{2,32}$")
USERNAME_CHAR = re.compile(r"[A-Za-z0-9_\u4e00-\u9fff]")
DEFAULT_PASSWORD = "123456"


def public_account(account):
    return {
        "id": str(account.id),
        "username": account.username,
        "displayName": account.display_name,
        "personId": account.person_id,
        "role": account.role,
        "active": account.active,
    }


def read_json(request):
    try:
        data = json.loads(request.body or b"{}")
    except (ValueError, RecursionError):
        return None
    return data if isinstance(data, dict) else None


def token_hash(token):
    return hashlib.sha256(token.encode()).hexdigest()


def current_account(request):
    token = request.COOKIES.get(COOKIE, "")
    if not token:
        return None
    session = LoginSession.objects.select_related("account").filter(
        token_hash=token_hash(token), expires_at__gt=timezone.now(), account__active=True,
    ).first()
    return session.account if session else None


def require_account(request):
    account = current_account(request)
    if account is None:
        return None, JsonResponse({"error": "请先登录。"}, status=401)
    return account, None


def require_admin(request):
    account, error = require_account(request)
    if error:
        return None, error
    if account.role != "admin":
        return None, JsonResponse({"error": "只有管理员可以管理账号。"}, status=403)
    return account, None


def valid_username(value):
    return isinstance(value, str) and USERNAME.fullmatch(value.strip()) is not None


def valid_password(value):
    return isinstance(value, str) and 6 <= len(value) <= 72


def valid_person_id(value):
    return isinstance(value, str) and len(value) <= 64


def issue_session(response, account):
    token = secrets.token_urlsafe(32)
    LoginSession.objects.filter(expires_at__lte=timezone.now()).delete()
    LoginSession.objects.create(
        token_hash=token_hash(token),
        account=account,
        expires_at=timezone.now() + timedelta(days=SESSION_DAYS),
    )
    response.set_cookie(
        COOKIE, token, max_age=SESSION_DAYS * 86400, httponly=True, samesite="Lax", path="/",
    )
    return response


def clear_session(request, response):
    token = request.COOKIES.get(COOKIE, "")
    if token:
        LoginSession.objects.filter(token_hash=token_hash(token)).delete()
    response.delete_cookie(COOKIE, path="/")
    return response


def known_person(person_id):
    if not person_id:
        return True
    record = Workspace.objects.filter(pk=1).first()
    people = record.people if record else []
    return any(isinstance(person, dict) and person.get("id") == person_id for person in people)


@ensure_csrf_cookie
@require_http_methods(["GET"])
def auth_status(request):
    account = current_account(request)
    return JsonResponse({
        "setupRequired": not Account.objects.exists(),
        "user": public_account(account) if account else None,
    })


@require_http_methods(["POST"])
def auth_setup(request):
    if Account.objects.exists():
        return JsonResponse({"error": "管理员账号已创建，请直接登录。"}, status=409)
    data = read_json(request)
    if not data:
        return JsonResponse({"error": "请求必须包含有效的 JSON。"}, status=400)
    username = str(data.get("username", "")).strip()
    password = data.get("password", "")
    display_name = str(data.get("displayName", "")).strip() or username
    if not valid_username(username) or not valid_password(password) or not display_name or len(display_name) > 80:
        return JsonResponse({"error": "请填写 2 到 32 位账号，以及至少 6 位密码。"}, status=400)
    account = Account.objects.create(
        username=username,
        password_hash=make_password(password),
        display_name=display_name,
        role="admin",
    )
    response = JsonResponse({"user": public_account(account)})
    return issue_session(response, account)


@require_http_methods(["POST"])
def auth_login(request):
    data = read_json(request)
    if not data:
        return JsonResponse({"error": "请求必须包含有效的 JSON。"}, status=400)
    username = str(data.get("username", "")).strip()
    password = data.get("password", "")
    account = Account.objects.filter(username=username, active=True).first()
    if account is None or not isinstance(password, str) or not check_password(password, account.password_hash):
        return JsonResponse({"error": "账号或密码不正确。"}, status=401)
    response = JsonResponse({"user": public_account(account)})
    return issue_session(response, account)


@require_http_methods(["POST"])
def auth_logout(request):
    return clear_session(request, JsonResponse({"ok": True}))


@require_http_methods(["POST"])
def auth_password(request):
    account, error = require_account(request)
    if error:
        return error
    data = read_json(request)
    if not data:
        return JsonResponse({"error": "请求必须包含有效的 JSON。"}, status=400)
    current = data.get("currentPassword", "")
    password = data.get("password", "")
    if not isinstance(current, str) or not check_password(current, account.password_hash):
        return JsonResponse({"error": "当前密码不正确。"}, status=400)
    if not valid_password(password):
        return JsonResponse({"error": "新密码至少 6 位。"}, status=400)
    account.password_hash = make_password(password)
    account.save(update_fields=["password_hash"])
    account.sessions.all().delete()
    response = JsonResponse({"user": public_account(account)})
    return issue_session(response, account)


@require_http_methods(["GET", "POST"])
def auth_accounts(request):
    admin, error = require_admin(request)
    if error:
        return error
    if request.method == "GET":
        accounts = [public_account(account) for account in Account.objects.order_by("created_at", "username")]
        return JsonResponse({"accounts": accounts})
    data = read_json(request)
    if not data:
        return JsonResponse({"error": "请求必须包含有效的 JSON。"}, status=400)
    username = str(data.get("username", "")).strip()
    password = data.get("password", "")
    display_name = str(data.get("displayName", "")).strip() or username
    person_id = str(data.get("personId", "")).strip()
    role = data.get("role", "member")
    if not valid_username(username) or not valid_password(password) or not display_name or len(display_name) > 80:
        return JsonResponse({"error": "请填写账号、姓名和至少 6 位密码。"}, status=400)
    if role not in ("admin", "project_manager", "member", "viewer") or not valid_person_id(person_id) or not known_person(person_id):
        return JsonResponse({"error": "角色或关联人员无效。"}, status=400)
    if Account.objects.filter(username=username).exists():
        return JsonResponse({"error": "这个账号已经存在。"}, status=409)
    if person_id and Account.objects.filter(person_id=person_id).exists():
        return JsonResponse({"error": "这位成员已经开通了登录账号。"}, status=409)
    account = Account.objects.create(
        username=username,
        password_hash=make_password(password),
        display_name=display_name,
        person_id=person_id,
        role=role,
    )
    return JsonResponse({"account": public_account(account)})


def default_username(name, taken):
    base = "".join(USERNAME_CHAR.findall(str(name or "").strip()))
    if len(base) < 2:
        base = (base + "成员")[:32]
    base = base[:32]
    candidate = base
    index = 2
    while candidate in taken:
        suffix = str(index)
        candidate = base[:32 - len(suffix)] + suffix
        index += 1
    return candidate


@require_http_methods(["POST"])
def auth_default_accounts(request):
    _, error = require_admin(request)
    if error:
        return error
    record = Workspace.objects.filter(pk=1).first()
    people = record.people if record and isinstance(record.people, list) else []
    created = []
    with transaction.atomic():
        accounts = list(Account.objects.select_for_update())
        linked = {account.person_id for account in accounts if account.person_id}
        taken = {account.username for account in accounts}
        for person in people:
            if not isinstance(person, dict):
                continue
            person_id = str(person.get("id") or "").strip()
            name = str(person.get("name") or "").strip()
            if not person_id or not name or person_id in linked or not valid_person_id(person_id):
                continue
            username = default_username(name, taken)
            account = Account.objects.create(
                username=username,
                password_hash=make_password(DEFAULT_PASSWORD),
                display_name=name[:80],
                person_id=person_id,
                role="member",
                active=True,
            )
            linked.add(person_id)
            taken.add(username)
            created.append(public_account(account))
    accounts = [public_account(account) for account in Account.objects.order_by("created_at", "username")]
    return JsonResponse({"created": created, "accounts": accounts})


@require_http_methods(["PATCH", "DELETE"])
def auth_account(request, account_id):
    admin, error = require_admin(request)
    if error:
        return error
    account = Account.objects.filter(pk=account_id).first()
    if account is None:
        return JsonResponse({"error": "账号不存在。"}, status=404)
    if request.method == "DELETE":
        if account.id == admin.id:
            return JsonResponse({"error": "不能删除当前登录的管理员账号。"}, status=400)
        account.delete()
        return JsonResponse({"ok": True})
    data = read_json(request)
    if not data:
        return JsonResponse({"error": "请求必须包含有效的 JSON。"}, status=400)
    if "displayName" in data:
        display_name = str(data.get("displayName", "")).strip()
        if not display_name or len(display_name) > 80:
            return JsonResponse({"error": "请填写姓名。"}, status=400)
        account.display_name = display_name
    if "personId" in data:
        person_id = str(data.get("personId", "")).strip()
        if not valid_person_id(person_id) or not known_person(person_id):
            return JsonResponse({"error": "关联人员无效。"}, status=400)
        if person_id and Account.objects.filter(person_id=person_id).exclude(pk=account.id).exists():
            return JsonResponse({"error": "这位成员已经开通了登录账号。"}, status=409)
        account.person_id = person_id
    role_changed = False
    if "role" in data:
        if data["role"] not in ("admin", "project_manager", "member", "viewer"):
            return JsonResponse({"error": "角色无效。"}, status=400)
        if account.id == admin.id and data["role"] != "admin":
            return JsonResponse({"error": "不能取消自己的管理员角色。"}, status=400)
        role_changed = account.role != data["role"]
        account.role = data["role"]
    if "active" in data:
        if type(data["active"]) is not bool:
            return JsonResponse({"error": "账号状态无效。"}, status=400)
        if account.id == admin.id and data["active"] is False:
            return JsonResponse({"error": "不能停用当前登录的管理员账号。"}, status=400)
        account.active = data["active"]
        if not account.active:
            account.sessions.all().delete()
    if "password" in data:
        if not valid_password(data.get("password")):
            return JsonResponse({"error": "新密码至少 6 位。"}, status=400)
        account.password_hash = make_password(data["password"])
        account.sessions.exclude(token_hash=token_hash(request.COOKIES.get(COOKIE, ""))).delete()
    account.save()
    if role_changed:
        account.sessions.all().delete()
    return JsonResponse({"account": public_account(account)})


def generate_reset_code(account):
    code = secrets.token_hex(12)
    account.reset_digest = token_hash(account.password_hash + code)
    account.reset_until = timezone.now() + timedelta(minutes=15)
    account.save(update_fields=["reset_digest", "reset_until"])
    return code


@require_http_methods(["POST"])
@transaction.atomic
def issue_reset(request, account_id):
    _, error = require_admin(request)
    if error:
        return error
    account = Account.objects.select_for_update().filter(pk=account_id, active=True).first()
    if not account:
        return JsonResponse({"error": "账号不存在或已停用。"}, status=404)
    return JsonResponse({"code": generate_reset_code(account)}, headers={"Cache-Control": "no-store"})


@require_http_methods(["POST"])
@transaction.atomic
def reset_password(request):
    data = read_json(request) or {}
    username, code, password = (data.get(k) for k in ("username", "code", "password"))
    invalid = JsonResponse({"error": "账号或重置码有误，或重置码已过期。"}, status=400)
    if not valid_username(username) or not isinstance(code, str) or len(code) != 24:
        return invalid
    if not valid_password(password):
        return JsonResponse({"error": "新密码需为 6 至 72 位。"}, status=400)
    account = Account.objects.select_for_update().filter(username=username.strip(), active=True).first()
    if not account or not account.reset_until or account.reset_until <= timezone.now():
        return invalid
    if not secrets.compare_digest(account.reset_digest, token_hash(account.password_hash + code)):
        return invalid
    account.password_hash = make_password(password)
    account.reset_digest = ""
    account.reset_until = None
    account.save(update_fields=["password_hash", "reset_digest", "reset_until"])
    account.sessions.all().delete()
    return JsonResponse({"ok": True})
