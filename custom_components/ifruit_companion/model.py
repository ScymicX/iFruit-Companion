"""Generate the native layout and a server-only, ordered action list."""

import hashlib
import math
import json
import re
import unicodedata

TYPES = {
    "heading": "",
    "divider": "",
    "status": "sensor binary_sensor climate media_player light switch input_boolean fan vacuum cover person device_tracker",
    "temperature": "climate",
    "text": "sensor binary_sensor",
    "metric": "sensor binary_sensor",
    "toggle": "light switch input_boolean",
    "slider": "light",
    "primary": "scene script button input_button",
    "button": "",
    "previous": "",
}
COLUMNS = {"pair": 2, "trio": 3, "quad": 4}
TYPES.update(
    toggleCell=TYPES["toggle"],
    switch=TYPES["toggle"],
    action=TYPES["toggle"],
    range="light",
    stepper="input_select select",
    meter="sensor",
)
COLORS = ("blue", "purple", "green", "amber", "red", "accent", "secondary")


PALETTE = set(COLORS) | set(
    "night charcoal paper silver white black ink slate mist".split()
)


def validate_theme(style, count=None):
    if not isinstance(style, dict):
        raise ValueError("Invalid theme")
    colors = (
        {"fill", "text"}
        if count is None
        else {"background", "surface", "header", "title", "text", "muted", "onAccent"}
    )
    for key, value in style.items():
        if key == "buttons" and count is not None:
            if not isinstance(value, dict) or not set(value) <= set(
                map(str, range(count))
            ):
                raise ValueError("Invalid button index")
            for button in value.values():
                validate_theme(button)
        elif key == "radius" or (key == "gap" and count is not None):
            if type(value) != int or not 0 <= value <= (48 if key == "radius" else 32):
                raise ValueError("Invalid size")
        elif key not in colors or value not in PALETTE:
            raise ValueError("Invalid theme color")


def digest(obj):
    return hashlib.sha256(json.dumps(obj, sort_keys=True).encode()).hexdigest()


def clean(s):
    s = " ".join(
        "".join(
            c for c in str(s) if not unicodedata.category(c).startswith("C")
        ).split()
    )
    return "-" if not s or s.startswith("IFRUIT_") else s[:72]


def status_text(state, entity):
    if not state:
        return "Unavailable"
    raw = state.state
    if state.attributes.get("device_class") == "battery_charging" or entity.endswith(
        ("_is_charging", "_battery_charging")
    ):
        return {"on": "Charging", "off": "Not charging"}.get(raw, clean(raw))
    value = raw.replace("_", " ")
    return clean(value[:1].upper() + value[1:])


def thermostat(state, entity, unit):
    attrs = state.attributes if state else {}
    target = attrs.get("temperature")
    step = attrs.get("target_temp_step") or (1 if unit == "°F" else 0.5)
    low, high = attrs.get("min_temp"), attrs.get("max_temp")
    valid = all(
        type(x) in (float, int) and math.isfinite(x) for x in (target, step, low, high)
    )
    if (
        not valid
        or not low <= target <= high
        or step <= 0
        or not (attrs.get("supported_features", 0) & 1)
    ):
        return "Unavailable", [None, None]
    actions = []
    for delta in (-step, step):
        n = round(min(high, max(low, target + delta)), 3)
        actions.append(
            ("climate", "set_temperature", entity, {"temperature": n})
            if n != target
            else None
        )
    return f"{target:g} {unit}", actions


def build(cfg, get=None, unit="°C", feedback=None):
    pages = cfg["pages"]
    if not 1 <= len(pages) <= 16 or cfg["color"] not in COLORS:
        raise ValueError("Check the theme and page count")
    styles = cfg.get("pageButtons", [cfg.get("theme", {}).get("buttons", {})] * len(pages))
    if not isinstance(styles, list) or len(styles) != len(pages):
        raise ValueError("Check page button styles")
    screens = []
    layout = dict(
        version=2,
        pages=[],
        theme=dict(
            background="night",
            header="charcoal",
            surface="charcoal",
            text="white",
            muted="mist",
            title="white",
            accent=cfg["color"],
            onAccent="black" if cfg["color"] == "amber" else "white",
            radius=24,
            gap=12,
        ),
    )
    actions = []
    for index, page in enumerate(pages):
        if not 1 <= len(page) <= 16:
            raise ValueError(f"Page {index + 1} needs 1–16 rows")
        rows = [r["type"] for r in page]
        if any(t == "toggleCell" or (t not in TYPES and t not in COLUMNS) for t in rows):
            raise ValueError("Unknown row type")
        native = {"divider": "text", "status": "metric", "temperature": "stepper", "previous": "button"}
        fields, keys = [], []
        hints = {}
        if feedback is not None:
            feedback.append(hints)
        controls = []
        for row in page:
            width = COLUMNS.get(row["type"])
            if not width:
                controls.append(row)
                continue
            cells = row["cells"]
            if not isinstance(cells, list) or len(cells) != width:
                raise ValueError("Check the number of columns")
            for cell in cells:
                if cell["type"] not in ("primary", "toggle", "button", "previous"):
                    raise ValueError("Invalid column action")
                controls.append(
                    dict(cell, type="toggleCell") if cell["type"] == "toggle" else cell
                )
        auto = len(pages) > 1 and not any(r["type"] == "button" for r in controls)
        if auto:
            keys.append("next")
        for r in controls:
            t, e, label = r["type"], r.get("id", ""), r["label"]
            domain = e.partition(".")[0]
            if not isinstance(label, str) or label != clean(label) or len(label) > 32:
                raise ValueError("Use short labels without extra spaces")
            if e and (
                not re.fullmatch(r"[a-z_]+\.[a-z0-9_]+", e)
                or domain not in TYPES[t].split()
            ):
                raise ValueError("Invalid entity")
            if not e and t not in ("text", "heading", "button", "previous", "divider"):
                raise ValueError("Select all required entities")
            state = get(e) if get and e else None
            if state is not None and state.state in ("unknown", "unavailable"):
                state = None
            val = (
                clean(f"{state.state} {state.attributes.get('unit_of_measurement','')}")
                if state
                else "—"
            )
            fields.append(label)
            if t == "text" and e:
                fields[-1] = clean(label + " " + val)
            if t == "divider":
                fields[-1] = (
                    "—" * 17 if label == "Divider" else clean("—— " + label + " ——")
                )
            if t == "status":
                fields.append(status_text(state, e))
            if t == "temperature":
                value, commands = thermostat(state, e, unit)
                fields[-1] = clean(label + " " + (value if get else "— " + unit))
                keys.extend(commands)
            if t == "metric":
                fields.append(val)
            if t in ("toggle", "switch", "action", "toggleCell"):
                if t != "toggleCell":
                    fields.append(
                        {"on": "On", "off": "Off"}.get(
                            state.state if state else "", "Unknown"
                        )
                    )
                if t != "toggleCell" and state and state.state in ("on", "off"):
                    hints[str(len(keys))] = len(fields) - 1
                keys.append(
                    (domain, "toggle", e, {})
                    if state and state.state in ("on", "off")
                    else None
                )
            if t == "stepper":
                fields[-1] = clean(label + " " + (state.state if state else "—"))
                for service in ("select_previous", "select_next"):
                    keys.append(
                        (domain, service, e, {"cycle": True}) if state else None
                    )
            if t == "meter":
                try:
                    value = float(state.state) if state else None
                except ValueError:
                    value = None
                if value is None or not 0 <= value <= 100:
                    fields[-1] = clean(label + " —")
                    value = 0
                fields.append(str(round(value)))
            if t in ("slider", "range"):
                step = r.get("step", 10)
                if step not in (5, 10, 20, 25):
                    raise ValueError("Invalid step size")
                b = state.attributes.get("brightness") if state else None
                if state and state.state == "off":
                    b = 0
                pct = (
                    round(b * 100 / 255)
                    if isinstance(b, (int, float)) and 0 <= b <= 255
                    else 0
                )
                if not isinstance(b, (int, float)) or not 0 <= b <= 255:
                    b = None
                    fields[-1] = clean(label + " —")
                fields.append(str(pct))
                for delta in (-step, step):
                    n = min(100, max(0, pct + delta))
                    keys.append(
                        (
                            "light",
                            "turn_on" if n else "turn_off",
                            e,
                            {"brightness_pct": n} if n else {},
                        )
                        if b is not None
                        else None
                    )
            if t == "primary":
                keys.append(
                    (
                        domain,
                        "press" if domain in ("input_button", "button") else "turn_on",
                        e,
                        {},
                    )
                    if get and get(e) and get(e).state != "unavailable"
                    else None
                )
            if t == "button":
                keys.append("next")
            if t == "previous":
                keys.append("previous")
        if len(fields) > 16 or not 1 <= len(keys) <= 12:
            raise ValueError(f"Page {index + 1} needs at most 16 fields and 1–12 actions including navigation")
        validate_theme({"buttons": styles[index]}, len(keys) - int(auto))
        screens.append(dict(rows=[native.get(t, t) for t in rows], auto=auto, buttons=styles[index]))
        layout["pages"].append(fields)
        actions.append(keys)
    theme = cfg.get("theme", {})
    validate_theme(theme, len(actions[0]))
    layout["rows"] = screens[0]["rows"]
    if screens[0]["auto"] or any(screen != screens[0] for screen in screens[1:]):
        layout.update(version=3, screens=screens)
        theme = {k: v for k, v in theme.items() if k != "buttons"}
    elif screens[0]["buttons"]:
        theme = dict(theme, buttons=screens[0]["buttons"])
    layout["theme"].update(theme)
    if get is None and len(json.dumps(layout).encode()) > 65536:
        raise ValueError("Shorten labels to fit the 64 KiB layout limit")
    return layout, actions
