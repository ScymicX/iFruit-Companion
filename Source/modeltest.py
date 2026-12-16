import sys, json, copy
from pathlib import Path

sys.path.insert(
    0,
    str(
        (Path(__file__).resolve().parents[1] / "HomeAssistant" if (Path(__file__).resolve().parents[1] / "HomeAssistant").is_dir() else Path(__file__).resolve().parents[1]) / "custom_components/ifruit_companion"
    ),
)
from model import build
from types import SimpleNamespace


def row(t, e=""):
    return dict(type=t, label="Lamp", id=e)


page = [
    row("heading"),
    row("text", "sensor.t"),
    row("toggle", "light.a"),
    row("toggle", "light.b"),
    row("slider", "light.a"),
    row("primary", "scene.home"),
    row("button"),
]
cfg = dict(color="blue", pages=[page] * 16)


def get(e):
    return SimpleNamespace(state="on", attributes={"brightness": 255})


layout, acts = build(cfg, get)
assert len(acts[0]) == 6 and len(layout["pages"][0]) == 10
assert acts[0][4][0:2] == ("scene", "turn_on") and acts[0][5] == "next"
assert acts[0][3][3]["brightness_pct"] == 100
assert build(cfg)[1][0][0] is None
for case in [
    [page] * 17,
    [page + [row("text")] * 7],
    [page, []],
    [[row("toggle", "lock.front")]],
    [[row("heading")]],
    [[row("button")] * 13],
]:
    try:
        build(dict(cfg, pages=case))
        raise AssertionError(case)
    except ValueError:
        pass
page = [
    row("heading"),
    row("switch", "light.a"),
    row("switch", "light.b"),
    row("range", "light.a"),
    dict(
        type="quad",
        cells=[
            row("toggle", "light.a"),
            row("primary", "scene.home"),
            row("previous"),
            row("button"),
        ],
    ),
    dict(type="trio", cells=[row("primary", "script.one")] * 3),
    row("primary", "button.test"),
    row("text"),
]
cfg["pages"] = [page] * 16
layout, acts = build(cfg, get)
assert layout["version"] == 2 and len(layout["pages"][0]) == 16
assert len(acts[0]) == 12 and acts[0][6:8] == ["previous", "next"]
assert acts[0][4][:2] == ("light", "toggle") and acts[0][11][:2] == ("button", "press")
assert build(cfg)[1][0][4] is None
for bad in [
    page + [row("text")],
    [dict(type="pair", cells=[row("button")])],
    [dict(type="pair", cells=[row("toggle", "lock.x"), row("button")])],
]:
    try:
        build(dict(cfg, pages=[bad]))
    except ValueError:
        pass
    else:
        raise AssertionError(bad)
other = [
    row("meter", "sensor.test"),
    row("stepper", "input_select.mode"),
    row("action", "switch.a"),
]
values, keys = build(
    dict(cfg, pages=[other]),
    lambda e: SimpleNamespace(
        state="65" if e.startswith("sensor") else "on", attributes={}
    ),
)
assert values["pages"][0][1] == "65"
assert [a[1] for a in keys[0]] == ["select_previous", "select_next", "toggle"]
styled = dict(
    cfg,
    theme={
        "text": "mist",
        "radius": 48,
        "gap": 0,
        "buttons": {"11": {"fill": "amber", "text": "black"}},
    },
)
layout, _ = build(styled, get)
assert layout["theme"]["buttons"]["11"]["fill"] == "amber"
for invalid in [
    {"gap": 33},
    {"text": "bad"},
    {"buttons": {"12": {}}},
    {"buttons": {"0": {"gap": 1}}},
]:
    try:
        build(dict(cfg, theme=invalid))
    except ValueError:
        pass
    else:
        raise AssertionError(invalid)
if len(sys.argv) > 1:
    Path(sys.argv[1]).write_text(json.dumps(layout))
print(
    "Limits, independent rows, action order, unavailable devices and domain restrictions OK"
)


def device(entity):
    if entity == "climate.room":
        return SimpleNamespace(
            state="heat",
            attributes=dict(
                temperature=17,
                current_temperature=20.8,
                target_temp_step=0.5,
                supported_features=1,
                min_temp=17,
                max_temp=25,
            ),
        )
    if entity == "binary_sensor.phone":
        return SimpleNamespace(
            state="on", attributes={"device_class": "battery_charging"}
        )
    return get(entity)


new_page = [
    row("divider"),
    row("status", "binary_sensor.phone"),
    row("temperature", "climate.room"),
    row("switch", "light.a"),
    row("previous"),
]
hints = []
screen, actions = build(dict(color="blue", pages=[new_page]), device, feedback=hints)
assert screen["rows"] == ["text", "metric", "stepper", "switch", "button"]
assert screen["pages"][0][2:4] == ["Charging", "Lamp 17 °C"]
assert hints == [{"2": 5}]
assert actions[0][0] is None and actions[0][1] == (
    "climate",
    "set_temperature",
    "climate.room",
    {"temperature": 17.5},
)
assert build(dict(color="blue", pages=[new_page]))[1][0][:2] == [None, None]
print("Charging, thermostat limits, layout mapping and optimistic slots OK")


# A full first page needs no spare field for automatic navigation.
first = [row("switch", "light.a")] + [row("text")] * 14
second = first[:-1]
hints = []
screen, actions = build(dict(color="blue", pages=[first, second, [row("heading")]]), get, feedback=hints)
assert screen["version"] == 3
assert [len(p) for p in screen["pages"]] == [16, 15, 1]
assert actions[0][0] == actions[1][0] == "next" and actions[2] == ["next"]
assert hints[0] == {"1": 1}
assert len(first) == 15
