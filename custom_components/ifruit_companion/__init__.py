"""iFruit Companion. Configuration is admin-only. Client requests carry no entity names."""

import asyncio
import secrets
import time
from pathlib import Path
from aiohttp import web
import voluptuous as vol
from homeassistant.components import frontend, panel_custom, websocket_api as ws
from homeassistant.components.http import HomeAssistantView, StaticPathConfig
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers import issue_registry as ir
from homeassistant.helpers.storage import Store
from .model import build, digest

DOMAIN = "ifruit_companion"
PATH = "ifruit-companion"
CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)


def layout_shape(layout, cfg):
    shape = digest([layout["version"], layout["rows"], layout["theme"], len(layout["pages"])])
    if layout["version"] == 3:
        types = [[row["type"] for row in page] for page in cfg["pages"]]
        shape = digest([shape, layout["screens"], types])
    elif any(r["type"] == "temperature" for r in cfg["pages"][0]):
        shape = digest([shape, [r["type"] for r in cfg["pages"][0]]])
    return shape


def update_repair(hass, pending):
    if pending:
        ir.async_create_issue(
            hass, DOMAIN, "windows_sync",
            is_fixable=False,
            severity=ir.IssueSeverity.WARNING,
            translation_key="windows_sync",
            translation_placeholders={
                "download_url": "https://github.com/ScymicX/iFruit-Store/releases/download/v0.2.1/ifruit_store.dll",
            },
            learn_more_url="https://github.com/ScymicX/iFruit-Store/releases/tag/v0.2.1",
        )
    else:
        ir.async_delete_issue(hass, DOMAIN, "windows_sync")


async def async_setup(hass, config):
    hass.data[DOMAIN] = {"lock": asyncio.Lock()}
    await hass.http.async_register_static_paths(
        [
            StaticPathConfig(
                "/ifruit-panel.js", str(Path(__file__).with_name("panel.js")), False
            )
        ]
    )
    hass.http.register_view(Client(hass))
    ws.async_register_command(hass, editor)
    return True


async def async_setup_entry(hass, entry):
    d = hass.data[DOMAIN]
    store = Store(hass, 1, DOMAIN + "." + entry.entry_id)
    d.update(store=store, data=await store.async_load() or {}, last=0)
    update_repair(hass, d["data"].get("pending"))
    await panel_custom.async_register_panel(
        hass,
        PATH,
        "ifruit-editor",
        sidebar_title="iFruit Companion",
        sidebar_icon="mdi:cellphone-cog",
        module_url="/ifruit-panel.js?v=094",
        require_admin=True,
    )
    return True


async def async_unload_entry(hass, entry):
    hass.data[DOMAIN].pop("data", None)
    update_repair(hass, False)
    frontend.async_remove_panel(hass, PATH)
    return True


async def async_remove_entry(hass, entry):
    await Store(hass, 1, DOMAIN + "." + entry.entry_id).async_remove()


@ws.websocket_command(
    {
        vol.Required("type"): "ifruit_companion/editor",
        vol.Required("op"): vol.In(["get", "save", "key", "revoke"]),
        vol.Optional("config"): dict,
    }
)
@ws.require_admin
@ws.async_response
async def editor(hass, connection, msg):
    d = hass.data[DOMAIN]
    async with d["lock"]:
        data = dict(d["data"])
        op = msg["op"]
        result = {}
        if op == "save":
            try:
                layout = build(msg["config"], unit=hass.config.units.temperature_unit)[0]
            except (KeyError, ValueError, TypeError, IndexError, AttributeError) as err:
                connection.send_error(msg["id"], "invalid", str(err))
                return
            data["config"] = msg["config"]
            if layout["version"] == 3:
                data["required_shape"] = layout_shape(layout, data["config"])
            else:
                data.pop("required_shape", None)
                data.pop("confirmed_shape", None)
        if op in ("key", "revoke"):
            data.pop("hash", None)
            data.pop("confirmed_shape", None)
            d["last"] = 0
            if op == "key":
                result["key"] = secrets.token_urlsafe(32)
                data["hash"] = digest(result["key"])
        if op != "get":
            data["pending"] = bool(
                data.get("hash") and data.get("required_shape")
                and data["required_shape"] != data.get("confirmed_shape")
            )
            await d["store"].async_save(data)
            update_repair(hass, data["pending"])
            d["data"] = data
        connection.send_result(
            msg["id"],
            dict(
                result,
                config=data.get("config"),
                paired="hash" in data,
                pending=data.get("pending", False),
                verified=bool(data.get("confirmed_shape")),
                online=time.monotonic() - d["last"] < 20 and bool(d["last"]),
            ),
        )


class Client(HomeAssistantView):
    url = "/api/ifruit_companion/v1"
    name = "api:ifruit_companion"
    requires_auth = False

    def __init__(self, hass):
        self.hass = hass

    async def post(self, request):
        d = self.hass.data[DOMAIN]
        data = d.get("data", {})
        if not data.get("hash") or not secrets.compare_digest(
            data["hash"], digest(request.headers.get("X-iFruit-Key", ""))
        ):
            raise web.HTTPUnauthorized()
        cfg = data.get("config")
        if not cfg:
            raise web.HTTPConflict()
        try:
            q = await request.json()
            page = q.get("page", 0)
            if type(page) != int or not 0 <= page < len(cfg["pages"]):
                raise ValueError()
        except (ValueError, AttributeError, TypeError):
            raise web.HTTPBadRequest() from None
        if data is not d.get("data"):
            raise web.HTTPConflict()
        layout, _ = build(cfg, unit=self.hass.config.units.temperature_unit)
        shape = layout_shape(layout, cfg)
        rev = digest(cfg)
        d["last"] = time.monotonic()
        if q.get("setup"):
            return web.json_response(dict(layout=layout, shape=shape))
        if q.get("shape") != shape:
            return web.json_response({"sync": True})

        # Setup downloads the file before the host parses it. Only a runtime
        # poll with the matching shape confirms the Windows side accepted it.
        if data.get("pending") and data.get("required_shape") == shape and "action" not in q:
            async with d["lock"]:
                if data is not d.get("data"):
                    raise web.HTTPConflict()
                confirmed = dict(data, pending=False, confirmed_shape=shape)
                await d["store"].async_save(confirmed)
                d["data"] = confirmed
                update_repair(self.hass, False)

        def current():
            feedback = []
            view, commands = build(
                cfg,
                self.hass.states.get,
                self.hass.config.units.temperature_unit,
                feedback,
            )
            return view, commands, feedback

        live, keys, feedback = current()
        if "action" in q:
            i = q["action"]
            if q.get("rev") != rev or type(i) != int or not 0 <= i < len(keys[page]):
                raise web.HTTPConflict()
            if d.get("busy") or time.monotonic() - d.get("press", -1) < 0.2:
                raise web.HTTPTooManyRequests()
            act = keys[page][i]
            if not act:
                raise web.HTTPConflict()
            if act in ("next", "previous"):
                page = (page + (1 if act == "next" else -1)) % len(keys)
            else:
                domain, service, e, params = act
                expected = None
                if service == "toggle":
                    before = self.hass.states.get(e)
                    if before is None or before.state not in ("on", "off"):
                        raise web.HTTPConflict()
                    expected = "off" if before.state == "on" else "on"
                d.update(press=time.monotonic(), busy=True)
                try:
                    await self.hass.services.async_call(
                        domain, service, dict(params, entity_id=e), blocking=True
                    )
                    if expected:
                        # Some integrations report the new state after the service returns.
                        for _ in range(15):
                            state = self.hass.states.get(e)
                            if not state or state.state in (
                                expected,
                                "unknown",
                                "unavailable",
                            ):
                                break
                            await asyncio.sleep(0.1)
                finally:
                    d["busy"] = False
                live, _, feedback = current()
        return web.json_response(
            dict(page=page, texts=live["pages"][page], rev=rev, feedback=feedback[page])
        )
