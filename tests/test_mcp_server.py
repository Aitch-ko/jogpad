"""The assistant's tools against the real HTTP API, without a running pad."""

import asyncio
import json

from fastapi.testclient import TestClient

from jogpad.api import create_app
from jogpad.config import Config
from jogpad.mcp_server import create_server, get_pad, get_settings, get_state, parse_presses


def client(config: Config | None = None) -> TestClient:
    return TestClient(create_app(config or Config()))


def test_state_reports_the_first_step() -> None:
    assert get_state(client())["step_mm"] == 0.01


def test_state_without_home_selection_reports_none() -> None:
    assert get_state(client())["home_selection"] is None


def test_pad_names_the_action_of_numpad_six() -> None:
    six = next(c for c in get_pad(client())["controls"] if c["id"] == "6")
    assert six["actions"] == {"press": "x_plus"}


def test_pad_lists_the_keys_of_each_action() -> None:
    assert get_pad(client())["keys_by_action"]["home"] == ["KEY_KPENTER"]


def test_pad_without_layout_has_no_controls() -> None:
    config = Config.model_validate({"input": {"layout": "none"}})
    assert get_pad(client(config))["controls"] == []


def test_settings_name_only_the_sounds_that_are_set() -> None:
    config = Config.model_validate({"sounds": {"home": "BEEP"}})
    assert get_settings(client(config))["sounds_set"] == ["home"]


def test_settings_name_the_locks_by_their_reason() -> None:
    assert get_settings(client())["locks"] == ["job running"]


def test_presses_leave_out_releases_and_keep_alives() -> None:
    press = {"code": 77, "name": "KEY_KP6", "pressed": True, "action": "x_plus", "control": "6"}
    release = {**press, "pressed": False}
    lines = [f"data: {json.dumps(press)}", "", ": keepalive", f"data: {json.dumps(release)}"]
    assert parse_presses(lines) == [{"key": "KEY_KP6", "action": "x_plus", "control": "6"}]


def test_every_tool_is_marked_read_only() -> None:
    tools = asyncio.run(create_server(client()).list_tools())
    assert {tool.name for tool in tools if tool.annotations.read_only_hint} == {
        "jogpad_state",
        "jogpad_pad",
        "jogpad_settings",
        "jogpad_watch_keys",
    }


def test_server_offers_only_the_read_only_tools() -> None:
    tools = asyncio.run(create_server(client()).list_tools())
    assert len(tools) == 4
