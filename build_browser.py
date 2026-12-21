from pathlib import Path

ROOT = Path(__file__).resolve().parent

VERSION = "0.3.0-dev.4.7.3"

MODULES = [
    "i18n.js",
    "session.js",
    "detector.js",
    "adapter.js",
    "client.js",
    "diagnostics.js",
    "controller.js",
    "panel.js",
]

legacy = (
    ROOT / "bridge.legacy.user.js"
).read_text(encoding="utf-8")

marker = "// Turbo Controller"

if legacy.count(marker) != 1:
    raise RuntimeError(
        "Cannot locate unique legacy Turbo section"
    )

start = legacy.index(marker)

end_marker = "document.body.append(panel);"

end = legacy.index(end_marker, start)

prefix = legacy[:start]
suffix = legacy[end:]

prefix = prefix.replace(
    "0.3.0-dev.3.3",
    VERSION
)

modules = []

for name in MODULES:
    path = ROOT / "browser" / name

    modules.append(
        "\n// Module: " + name + "\n" +
        path.read_text(encoding="utf-8")
    )

integration = """
    // Mount modular Turbo Assisted panel
    mountTurboPanel({body, panel, BASE});

"""

output = (
    prefix +
    "\n".join(modules) +
    integration +
    suffix
)

# Remove whitespace-only lines from generated source.
output = "\n".join(
    line if line.strip() else ""
    for line in output.split("\n")
)

target = ROOT / "bridge.generated.user.js"

target.write_text(
    output,
    encoding="utf-8"
)

print("Build successful")
print("Version:", VERSION)
print("Modules:", len(MODULES))
print("Output:", target.name)
print("Size:", target.stat().st_size, "bytes")
