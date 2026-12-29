"""The built frontend served by FastAPI, only from inside frontend/dist."""

import pytest
from accountable import main


@pytest.fixture
def dist(tmp_path, monkeypatch):
    folder = tmp_path / "dist"
    (folder / "assets").mkdir(parents=True)
    (folder / "fonts").mkdir()
    (folder / "index.html").write_text("<!doctype html><title>Accountable app</title>")
    (folder / "assets" / "app.js").write_text("console.log('app')")
    (folder / "fonts" / "font.woff2").write_bytes(b"font bytes")
    (folder / "config.js").write_text("window.FromDist = true;")
    monkeypatch.setattr(main, "DIST", folder)
    return folder


@pytest.mark.parametrize("path", ["/", "/deals/5", "/organizations/abc", "/no/such/page", "/pipeline"])
def test_client_routes_get_the_app_shell(api, dist, path):
    reply = api.get(path)
    assert reply.status_code == 200
    assert "Accountable app" in reply.text


@pytest.mark.parametrize(
    "path",
    ["/assets/app.js", "/fonts/font.woff2", "/index.html"],
)
def test_files_in_dist_are_served(api, dist, path):
    reply = api.get(path)
    assert reply.status_code == 200


def test_config_script_comes_from_settings_not_dist(api, dist):
    reply = api.get("/config.js")
    assert reply.status_code == 200
    assert "window.AccountableConfig" in reply.text
    assert "FromDist" not in reply.text


@pytest.mark.parametrize(
    "path",
    [
        "/package.json",
        "/README.md",
        "/backend/accountable/main.py",
        "/.env",
        "/../package.json",
        "/../README.md",
        "/..%2fpackage.json",
        "/%2e%2e/package.json",
        "/assets/../../package.json",
        "/assets/..%2f..%2fpackage.json",
    ],
)
def test_repo_files_and_traversal_are_refused(api, dist, path):
    reply = api.get(path)
    assert reply.status_code == 404
    assert '"workspaces"' not in reply.text
    assert "uv_build" not in reply.text
    assert "Accountable app" not in reply.text


def test_a_symlink_outside_dist_is_refused(api, dist):
    link = dist / "linked.txt"
    link.symlink_to(main.ROOT / "package.json")
    reply = api.get("/linked.txt")
    assert reply.status_code == 404
    assert '"workspaces"' not in reply.text


def test_unknown_api_paths_answer_with_json_404(api, dist):
    reply = api.get("/api/nothing-here")
    assert reply.status_code == 404
    assert reply.headers["content-type"].startswith("application/json")
    assert reply.json() == {"detail": "Not Found"}


def test_missing_build_still_runs_without_crashing(api, tmp_path, monkeypatch):
    monkeypatch.setattr(main, "DIST", tmp_path / "missing")
    assert api.get("/").status_code == 404
    assert api.get("/assets/app.js").status_code == 404
    assert api.get("/api/meta").status_code == 200
    assert api.get("/config.js").status_code == 200
