"""MCP server for assistants: answers questions about the pad from jogpad's HTTP API.

It runs next to the assistant, not on the printer, and only reads. Moving stays
with the pad: a spoken round trip takes seconds, and nothing an assistant says
may move a machine. Needs the extra `jogpad[mcp]`.
"""

from __future__ import annotations

import json
import threading
from typing import Any

import httpx2
from mcp.server.mcpserver import MCPServer
from mcp.types import ToolAnnotations

from jogpad import __version__

WATCH_MAX_S = 30.0
READ_ONLY = ToolAnnotations(read_only_hint=True, destructive_hint=False, open_world_hint=False)

INSTRUCTIONS = (
    "jogpad turns a macro pad or keypad into a jog pendant for a Klipper printer. "
    "These tools only read: they cannot move, home, switch or configure anything, and "
    "no tool exists for that on purpose. The person moves the machine with the pad. "
    "Answer briefly; the person may be listening, with hands on the machine."
)


def create_server(client: httpx2.Client) -> MCPServer:
    """`client` has the jogpad web address as its base URL."""
    server: MCPServer = MCPServer("jogpad", version=__version__, instructions=INSTRUCTIONS)

    @server.tool(annotations=READ_ONLY)
    def jogpad_state() -> dict[str, Any]:
        """Current step size in mm, the axis on the knob, the axes picked in an open HOME
        selection (null: none open), the last refusal with its reason, and whether
        jogpad is switched on."""
        return get_state(client)

    @server.tool(annotations=READ_ONLY)
    def jogpad_pad() -> dict[str, Any]:
        """The pad: every key and knob with its label, its position (column x, row y,
        from the top left) and the action of each part (press; turning left or
        right for knobs). Also the actions and their keys."""
        return get_pad(client)

    @server.tool(annotations=READ_ONLY)
    def jogpad_settings() -> dict[str, Any]:
        """Step sizes, speeds of held keys, reversed axes, knob axes, HOME time out,
        which sounds are set, the locks that refuse keys, and the jogpad version."""
        return get_settings(client)

    @server.tool(annotations=READ_ONLY)
    def jogpad_watch_keys(seconds: float = 10.0) -> list[dict[str, Any]]:
        """Key presses on the pad during the next `seconds` (at most 30), each with its
        action. Ask the person to press a key to learn what it does. Presses still
        move the machine as usual while this watches."""
        return watch_keys(client, seconds)

    return server


def get_state(client: httpx2.Client) -> dict[str, Any]:
    state = _get(client, "/api/state")
    return {
        "step_mm": state["step"],
        "knob_axis": state["selected_axis"],
        "home_selection": state["home_selection"],
        "last_refusal": state["last_refusal"],
        "switched_on": state["switched_on"],
        "learning_keys": state["learning"],
    }


def get_pad(client: httpx2.Client) -> dict[str, Any]:
    pad = _get(client, "/api/pad")
    keys = _get(client, "/api/config")["input"]["keys"]
    layout = pad["layout"]
    controls = []
    for control in layout["controls"] if layout else []:
        controls.append(
            {
                "id": control["id"],
                "label": control["label"],
                "kind": control["kind"],
                "x": control["x"],
                "y": control["y"],
                "actions": pad["actions"].get(control["id"], {}),
            }
        )
    return {
        "layout": layout["name"] if layout else None,
        "controls": controls,
        "keys_by_action": keys,
    }


def get_settings(client: httpx2.Client) -> dict[str, Any]:
    config = _get(client, "/api/config")
    jog = config["jog"]
    return {
        "version": _get(client, "/api/version")["version"],
        "steps_mm": jog["steps"],
        "hold_speeds_mm_s": {
            "xy": jog["hold_speeds_xy"],
            "z": jog["hold_speeds_z"],
            "e": jog["hold_speeds_e"],
        },
        "reversed_axes": jog["invert"],
        "knob_axes": jog["select_axes"],
        "home_timeout_s": jog["home_timeout"],
        "sounds_set": [name for name, gcode in config["sounds"].items() if gcode],
        "locks": [lock["reason"] for lock in config["machine"]["locks"]],
    }


def watch_keys(client: httpx2.Client, seconds: float) -> list[dict[str, Any]]:
    seconds = min(max(seconds, 0.0), WATCH_MAX_S)
    lines: list[str] = []
    # No read time out: the stream is quiet between presses, and the timer ends it.
    timeout = httpx2.Timeout(10.0, read=None)
    with client.stream("GET", "/api/events", timeout=timeout) as response:
        response.raise_for_status()
        # A read time out restarts with every line, so a press late in the window
        # would stretch it; closing the stream from a timer ends it on time.
        timer = threading.Timer(seconds, response.close)
        timer.start()
        try:
            for line in response.iter_lines():
                lines.append(line)
        except (httpx2.TransportError, httpx2.StreamError):
            pass
        finally:
            timer.cancel()
    return parse_presses(lines)


def parse_presses(lines: list[str]) -> list[dict[str, Any]]:
    """Presses from server-sent event lines; releases and keep-alives are left out."""
    presses = []
    for line in lines:
        if not line.startswith("data: "):
            continue
        event = json.loads(line.removeprefix("data: "))
        if event["pressed"]:
            presses.append(
                {"key": event["name"], "action": event["action"], "control": event["control"]}
            )
    return presses


def _get(client: httpx2.Client, path: str) -> Any:
    response = client.get(path)
    response.raise_for_status()
    return response.json()
