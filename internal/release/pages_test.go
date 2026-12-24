package release

import (
	"encoding/xml"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"
	"testing/fstest"
	"time"
	"unicode/utf8"

	"github.com/gombit-dev/gombit/config"
	"github.com/gombit-dev/gombit/database"
	"github.com/gombit-dev/gombit/framework"
)

// newPagesApp serves the release pages over a fresh database with releases.
func newPagesApp(t *testing.T, files fstest.MapFS, releases ...Release) *framework.App {
	t.Helper()
	cfg := config.Default()
	cfg.Logging.Level = "error"
	cfg.Database.Driver = "sqlite"
	cfg.Database.DSN = "file:" + filepath.Join(t.TempDir(), "test.db")
	db, err := database.Open(cfg.Database)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = db.Close() })
	if err := db.AutoMigrate(&Release{}); err != nil {
		t.Fatal(err)
	}
	if len(releases) > 0 {
		if err := db.Create(&releases).Error; err != nil {
			t.Fatal(err)
		}
	}
	app, err := framework.New(framework.WithConfig(cfg), framework.WithDatabase(db))
	if err != nil {
		t.Fatal(err)
	}
	RegisterPages(app, files)
	return app
}

func get(t *testing.T, app *framework.App, path string) *httptest.ResponseRecorder {
	t.Helper()
	rec := httptest.NewRecorder()
	app.Router().ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
	return rec
}

func shellFS() fstest.MapFS {
	return fstest.MapFS{
		"release-shell.html": {Data: []byte("<!doctype html><head><!--head--><!--/head--></head><main><!--release-content--></main>")},
		"404.html":           {Data: []byte("<!doctype html>no such page")},
	}
}

func TestReleasePage(t *testing.T) {
	app := newPagesApp(t, shellFS(), Release{
		Tag:         "v1.2.0",
		Url:         "https://github.com/gombit-dev/gombit/releases/tag/v1.2.0",
		PublishedAt: "2026-12-01T10:00:00Z",
		Tldr:        "- Adds <widgets>\n- Fixes `login`\n",
		TldrStatus:  TldrReady,
		Body:        "## What's Changed\n* One in https://example.com/pull/1\n\n<script>alert(1)</script>\n\n[x](javascript:alert(1))",
	})

	rec := get(t, app, "/releases/v1.2.0")
	body := rec.Body.String()
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d: %s", rec.Code, body)
	}
	for _, want := range []string{
		"<title>Gombit v1.2.0 release notes</title>",
		`<link rel="canonical" href="https://gombit.dev/releases/v1.2.0">`,
		`content="What changed in Gombit v1.2.0. Adds &lt;widgets&gt; Fixes login"`,
		"<h1>Gombit v1.2.0</h1>",
		"Released December 1, 2026",
		"<li>Adds &lt;widgets&gt;</li>",
		"What's Changed</h2>",
		`<a href="https://example.com/pull/1">`,
	} {
		if !strings.Contains(body, want) {
			t.Errorf("page lacks %q:\n%s", want, body)
		}
	}
	for _, unsafe := range []string{"<script", "javascript:", "<!--head-->", "<!--release-content-->"} {
		if strings.Contains(body, unsafe) {
			t.Errorf("page contains %q:\n%s", unsafe, body)
		}
	}
	if csp := rec.Header().Get("Content-Security-Policy"); !strings.Contains(csp, "style-src 'self'") {
		t.Errorf("CSP = %q, want the browser policy", csp)
	}
}

func TestReleasePageBeforeItsSummary(t *testing.T) {
	app := newPagesApp(t, nil, Release{Tag: "v1.0.0", TldrStatus: TldrPending, Tldr: "- stale", Body: "Notes"})
	rec := get(t, app, "/releases/v1.0.0")
	if body := rec.Body.String(); rec.Code != http.StatusOK || strings.Contains(body, "stale") || !strings.Contains(body, "<p>Notes</p>") {
		t.Errorf("GET /releases/v1.0.0 = %d %s, want the notes without a summary", rec.Code, body)
	}
}

func TestUnknownReleaseIsNotFound(t *testing.T) {
	rec := get(t, newPagesApp(t, shellFS()), "/releases/v9.9.9")
	if rec.Code != http.StatusNotFound || !strings.Contains(rec.Body.String(), "no such page") {
		t.Errorf("GET /releases/v9.9.9 = %d %q, want 404 and 404.html", rec.Code, rec.Body.String())
	}
}

func TestReleaseListIsNewestFirst(t *testing.T) {
	app := newPagesApp(t, shellFS(),
		Release{Tag: "v1.1.0", PublishedAt: "2026-11-01T00:00:00Z"},
		Release{Tag: "v1.2.0", PublishedAt: "2026-12-01T00:00:00Z"},
		Release{Tag: "v1.0.0", PublishedAt: "2026-10-01T00:00:00Z"},
	)
	body := get(t, app, "/releases").Body.String()
	last := -1
	for _, tag := range []string{"v1.2.0", "v1.1.0", "v1.0.0"} {
		at := strings.Index(body, `<a href="/releases/`+tag+`">`)
		if at <= last {
			t.Fatalf("%s is missing or out of order:\n%s", tag, body)
		}
		last = at
	}
}

func TestReleasesSitemap(t *testing.T) {
	older := time.Date(2026, 10, 1, 0, 0, 0, 0, time.UTC)
	newer := time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC)
	first, second := Release{Tag: "v1.0.0"}, Release{Tag: "v1.1.0"}
	first.UpdatedAt, second.UpdatedAt = newer, older
	first.PublishedAt, second.PublishedAt = "2026-09-01T00:00:00Z", "2026-10-01T00:00:00Z"

	rec := get(t, newPagesApp(t, nil, first, second), "/sitemap-releases.xml")
	var got struct {
		XMLName xml.Name `xml:"http://www.sitemaps.org/schemas/sitemap/0.9 urlset"`
		URLs    []struct {
			Loc     string `xml:"loc"`
			Lastmod string `xml:"lastmod"`
		} `xml:"url"`
	}
	if err := xml.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatalf("%v in %s", err, rec.Body.String())
	}
	if contentType := rec.Header().Get("Content-Type"); !strings.HasPrefix(contentType, "application/xml") {
		t.Errorf("Content-Type = %q, want XML", contentType)
	}
	want := [][2]string{
		{"https://gombit.dev/releases", "2026-12-01"},
		{"https://gombit.dev/releases/v1.1.0", "2026-10-01"},
		{"https://gombit.dev/releases/v1.0.0", "2026-12-01"},
	}
	if len(got.URLs) != len(want) {
		t.Fatalf("got %d URLs, want %d: %s", len(got.URLs), len(want), rec.Body.String())
	}
	for i, w := range want {
		if got.URLs[i].Loc != w[0] || got.URLs[i].Lastmod != w[1] {
			t.Errorf("URL %d = %v, want %v", i, got.URLs[i], w)
		}
	}
}

func TestDescriptionIsCutAtAWord(t *testing.T) {
	r := Release{Tag: "v1.0.0", TldrStatus: TldrReady, Tldr: "- " + strings.Repeat("palavrão ", 40)}
	got := r.description()
	if n := utf8.RuneCountInString(got); n > descriptionLength || !strings.HasSuffix(got, "palavrão…") {
		t.Errorf("description = %q (%d characters), want at most %d, ending on a word", got, n, descriptionLength)
	}
}
