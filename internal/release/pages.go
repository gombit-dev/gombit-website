package release

import (
	"bytes"
	_ "embed"
	"encoding/xml"
	"errors"
	"html/template"
	"io/fs"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/gombit-dev/gombit/framework"
	"github.com/yuin/goldmark"
	"github.com/yuin/goldmark/extension"
	"gorm.io/gorm"

	"github.com/gombit-dev/gombit-website/internal/web"
)

const (
	siteURL           = "https://gombit.dev"
	descriptionLength = 160
)

//go:embed pages.gohtml
var pageTemplates string

var templates = template.Must(template.New("pages").Parse(pageTemplates))

// Release notes come from our own GitHub releases, through the signed webhook.
// goldmark still leaves out raw HTML and javascript: links by default.
var markdown = goldmark.New(goldmark.WithExtensions(extension.GFM))

// bareShell stands in for the frontend's when none is embedded (gombit dev).
const bareShell = "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><!--head--><!--/head--></head><body><!--release-content--></body></html>"

// Pages serves the releases as HTML the server renders. Releases arrive through
// the webhook, after the frontend is built, so they cannot be prerendered with
// the site's other pages (frontend/scripts/prerender.mjs).
type Pages struct {
	DB    *gorm.DB
	Files fs.FS // the embedded frontend
}

// RegisterPages mounts /releases, /releases/{tag} and the releases' sitemap.
func RegisterPages(app *framework.App, files fs.FS) {
	p := &Pages{DB: app.DB(), Files: files}
	for path, handler := range map[string]gin.HandlerFunc{
		"/releases":             p.list,
		"/releases/:tag":        p.show,
		"/sitemap-releases.xml": p.sitemap,
	} {
		app.Router().GET(path, handler)
		app.Router().HEAD(path, handler)
	}
}

// view is what pages.gohtml renders: Releases for the list, Release for a page.
type view struct {
	Title, Description, URL, Image string
	Releases                       []Release
	Release                        *Release
	Notes                          template.HTML
}

func (p *Pages) list(c *gin.Context) {
	releases, err := p.newestFirst(c)
	if err != nil {
		p.fail(c, err)
		return
	}
	p.render(c, "list", view{
		Title:       "Releases — Gombit",
		Description: "Every release of Gombit, the batteries-included web framework for Go, with a summary and the full notes of each.",
		URL:         siteURL + "/releases",
		Releases:    releases,
	})
}

func (p *Pages) show(c *gin.Context) {
	var release Release
	if err := p.DB.WithContext(c.Request.Context()).Where("tag = ?", c.Param("tag")).First(&release).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			web.NotFound(c, p.Files)
			return
		}
		p.fail(c, err)
		return
	}
	var notes bytes.Buffer
	if err := markdown.Convert([]byte(release.Body), &notes); err != nil {
		p.fail(c, err)
		return
	}
	p.render(c, "show", view{
		Title:       "Gombit " + release.Tag + " release notes",
		Description: release.description(),
		URL:         release.pageURL(),
		Release:     &release,
		Notes:       template.HTML(notes.String()), // #nosec G203 -- goldmark's output, raw HTML left out
	})
}

func (p *Pages) sitemap(c *gin.Context) {
	releases, err := p.newestFirst(c)
	if err != nil {
		p.fail(c, err)
		return
	}
	type entry struct {
		Loc     string `xml:"loc"`
		Lastmod string `xml:"lastmod,omitempty"`
	}
	list := entry{Loc: siteURL + "/releases"}
	entries := []entry{list}
	for _, r := range releases {
		date := r.UpdatedAt.UTC().Format(time.DateOnly)
		entries[0].Lastmod = max(entries[0].Lastmod, date)
		entries = append(entries, entry{Loc: r.pageURL(), Lastmod: date})
	}
	body, err := xml.MarshalIndent(struct {
		XMLName xml.Name `xml:"http://www.sitemaps.org/schemas/sitemap/0.9 urlset"`
		URLs    []entry  `xml:"url"`
	}{URLs: entries}, "", "  ")
	if err != nil {
		p.fail(c, err)
		return
	}
	c.Data(http.StatusOK, "application/xml; charset=utf-8", append([]byte(xml.Header), body...))
}

func (p *Pages) newestFirst(c *gin.Context) ([]Release, error) {
	var releases []Release
	err := p.DB.WithContext(c.Request.Context()).Order("published_at DESC, id DESC").Find(&releases).Error
	return releases, err
}

// render puts the named page into the frontend's release-shell.html.
func (p *Pages) render(c *gin.Context, name string, v view) {
	v.Image = siteURL + "/og.png"
	shell, err := fs.ReadFile(p.Files, "release-shell.html")
	if err != nil {
		shell = []byte(bareShell)
	}
	document := string(shell)
	for marker, part := range map[string]string{
		"<!--head--><!--/head-->": "head",
		"<!--release-content-->":  name,
	} {
		var out strings.Builder
		if err := templates.ExecuteTemplate(&out, part, v); err != nil {
			p.fail(c, err)
			return
		}
		document = strings.Replace(document, marker, out.String(), 1)
	}
	web.WriteHTML(c, http.StatusOK, []byte(document))
}

func (p *Pages) fail(c *gin.Context, err error) {
	_ = c.Error(err)
	web.WriteHTML(c, http.StatusInternalServerError, []byte("<!doctype html><title>Something went wrong</title><h1>Something went wrong</h1><p>Please try again in a moment.</p>"))
}

func (r Release) pageURL() string {
	return siteURL + "/releases/" + url.PathEscape(r.Tag)
}

// Published is the release's date for a reader, or what GitHub sent when that
// is not a timestamp.
func (r Release) Published() string {
	at, err := time.Parse(time.RFC3339, r.PublishedAt)
	if err != nil {
		return r.PublishedAt
	}
	return at.UTC().Format("January 2, 2006")
}

// Summary is the TL;DR's bullets, once it has been generated.
func (r Release) Summary() []string {
	if r.TldrStatus != TldrReady {
		return nil
	}
	var bullets []string
	for line := range strings.Lines(r.Tldr) {
		line = strings.TrimSpace(line)
		line = strings.TrimSpace(strings.TrimLeft(line, "-*"))
		line = strings.ReplaceAll(line, "`", "") // shown as text, here and in descriptions
		if line != "" {
			bullets = append(bullets, line)
		}
	}
	return bullets
}

// description is the summary cut at a word to what a search result shows.
func (r Release) description() string {
	text := "What changed in Gombit " + r.Tag + ". " + strings.Join(r.Summary(), " ")
	runes := []rune(strings.TrimSpace(text))
	if len(runes) <= descriptionLength {
		return string(runes)
	}
	cut := string(runes[:descriptionLength-1])
	if i := strings.LastIndexByte(cut, ' '); i > 0 {
		cut = cut[:i]
	}
	return cut + "…"
}
