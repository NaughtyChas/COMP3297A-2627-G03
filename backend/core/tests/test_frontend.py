"""Keep SPA navigation separate from API and static-file responses."""

from pathlib import Path
from tempfile import TemporaryDirectory

from django.test import SimpleTestCase, override_settings


class FrontendServingTests(SimpleTestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        root = Path(directory.name)
        (root / "index.html").write_text("<!doctype html><main>SPA entry</main>")
        (root / "assets").mkdir()
        (root / "assets" / "app.js").write_text("console.log('asset')")
        settings = override_settings(DEBUG=False, STATIC_ROOT=root)
        settings.enable()
        self.addCleanup(settings.disable)

    def test_navigation_serves_the_collected_index(self):
        for path in ["/", "/some/page"]:
            with self.subTest(path=path):
                response = self.client.get(path)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response["Content-Type"], "text/html")
                self.assertEqual(response["Cache-Control"], "no-cache")
                self.assertIn(b"SPA entry", b"".join(response.streaming_content))

    def test_static_files_are_served_by_whitenoise(self):
        response = self.client.get("/static/assets/app.js")
        self.assertEqual(response.status_code, 200)
        self.assertIn("javascript", response["Content-Type"])
        self.assertIn(b"console.log", b"".join(response.streaming_content))

    def test_missing_assets_do_not_return_the_spa(self):
        for path in ["/static/missing.js", "/assets/missing.js", "/favicon.ico"]:
            with self.subTest(path=path):
                response = self.client.get(path)
                self.assertEqual(response.status_code, 404)
                self.assertNotContains(response, "SPA entry", status_code=404)

    def test_unknown_api_still_returns_json(self):
        response = self.client.get("/api/unknown/")
        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.json()["error"]["code"], "not_found")
