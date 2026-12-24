package web

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"testing/fstest"

	"github.com/gin-gonic/gin"
	"github.com/gombit-dev/gombit/config"
	"github.com/gombit-dev/gombit/framework"
)

func TestPages(t *testing.T) {
	files := fstest.MapFS{
		"index.html":           {Data: []byte("<!doctype html>landing")},
		"404.html":             {Data: []byte("<!doctype html>missing")},
		"guide/index.html":     {Data: []byte("<!doctype html>guide")},
		"guide/cli/index.html": {Data: []byte("<!doctype html>cli")},
		"guide/cli.md":         {Data: []byte("# CLI")},
		"robots.txt":           {Data: []byte("User-agent: *")},
		"sitemap.xml":          {Data: []byte("<?xml version=\"1.0\"?><sitemapindex/>")},
		"assets/app-1a2b3c.js": {Data: []byte("let a")},
	}
	cfg := config.Default()
	cfg.Logging.Level = "error"
	app, err := framework.New(framework.WithConfig(cfg), framework.WithEmbeddedFrontend(files))
	if err != nil {
		t.Fatal(err)
	}
	app.Router().Use(
		// Cookie mode's CSRF middleware sets one on every safe request.
		func(c *gin.Context) { c.Header("Set-Cookie", "gombit_csrf=x") },
		Pages(files, "/login", "/app"),
	)

	const immutable = "public, max-age=31536000, immutable"
	for _, tc := range []struct {
		path, body, contentType, cache string
		status                         int
	}{
		{path: "/", status: 200, body: "landing", contentType: "text/html"},
		{path: "/guide", status: 200, body: "guide", contentType: "text/html"},
		{path: "/guide/", status: 200, body: "guide", contentType: "text/html"},
		{path: "/guide/cli", status: 200, body: "cli", contentType: "text/html"},
		{path: "/guide/cli.md", status: 200, body: "# CLI", contentType: "text/"},
		{path: "/robots.txt", status: 200, body: "User-agent", contentType: "text/plain"},
		{path: "/sitemap.xml", status: 200, body: "sitemapindex", contentType: "xml"},
		{path: "/assets/app-1a2b3c.js", status: 200, body: "let a", contentType: "javascript", cache: immutable},
		{path: "/login", status: 200, body: "landing", contentType: "text/html"},
		{path: "/app/products/new", status: 200, body: "landing", contentType: "text/html"},
		{path: "/apple", status: 404, body: "missing", contentType: "text/html"},
		{path: "/guide/nope", status: 404, body: "missing", contentType: "text/html"},
		{path: "/assets/gone.js", status: 404, body: "missing", contentType: "text/html"},
		{path: "/api/v1/nope", status: 404, body: `"error"`, contentType: "application/json"},
		{path: "/livez", status: 200, body: "ok", contentType: "application/json"},
	} {
		rec := httptest.NewRecorder()
		app.Router().ServeHTTP(rec, httptest.NewRequest(http.MethodGet, tc.path, nil))
		header := rec.Header()
		if rec.Code != tc.status || !strings.Contains(rec.Body.String(), tc.body) || !strings.Contains(header.Get("Content-Type"), tc.contentType) {
			t.Errorf("GET %s = %d %q %q, want %d %q %q", tc.path, rec.Code, header.Get("Content-Type"), rec.Body.String(), tc.status, tc.contentType, tc.body)
		}
		if got := header.Get("Cache-Control"); got != tc.cache {
			t.Errorf("GET %s Cache-Control = %q, want %q", tc.path, got, tc.cache)
		}
		if tc.cache != "" && header.Get("Set-Cookie") != "" {
			t.Errorf("GET %s sets a cookie, so no CDN stores it", tc.path)
		}
		if tc.contentType == "text/html" && !strings.Contains(header.Get("Content-Security-Policy"), "script-src 'self'") {
			t.Errorf("GET %s CSP = %q, want the browser policy", tc.path, header.Get("Content-Security-Policy"))
		}
	}
}
