package web

import (
	"io/fs"
	"net/http"
	"path"
	"strings"

	"github.com/gin-gonic/gin"
)

// contentSecurityPolicy is the framework's policy for a page (docs/security.md
// in gombit), which it does not export.
const contentSecurityPolicy = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'"

// WriteHTML answers with an HTML document and the headers a browser page needs.
// The framework's default for a response is its API policy, which blocks a
// page's own styles and scripts.
func WriteHTML(c *gin.Context, status int, document []byte) {
	c.Header("Content-Security-Policy", contentSecurityPolicy)
	c.Header("Referrer-Policy", "strict-origin-when-cross-origin")
	c.Header("X-Frame-Options", "DENY")
	c.Data(status, "text/html; charset=utf-8", document)
}

// NotFound answers 404 with the build's 404.html.
func NotFound(c *gin.Context, files fs.FS) {
	document, err := fs.ReadFile(files, "404.html")
	if err != nil {
		document = []byte("<!doctype html><title>Page not found</title><h1>Page not found</h1>")
	}
	WriteHTML(c, http.StatusNotFound, document)
	c.Abort()
}

// Pages serves the build's page for a URL (/guide/cli is guide/cli/index.html),
// a 404 for a URL it has nothing for, and hashed assets that caches may keep.
// Paths at or under one of clientPaths are the client router's: the framework
// answers those with index.html, as it would every path without this.
//
// Add it with app.Router().Use after every route is registered, so that it only
// sees requests no route matched.
//
// This stands in for a gombit feature that is not released yet. Once go.mod has
// a release with framework.WithSPAFallback, delete Pages and pass framework.New
// WithSPAFallback(clientPaths...) and WithImmutableAssets("/assets").
func Pages(files fs.FS, clientPaths ...string) gin.HandlerFunc {
	if !isFile(files, "index.html") {
		// No frontend is embedded (go run, tests).
		return func(*gin.Context) {}
	}
	return func(c *gin.Context) {
		if c.FullPath() != "" || (c.Request.Method != http.MethodGet && c.Request.Method != http.MethodHead) {
			return
		}
		urlPath := path.Clean("/" + c.Request.URL.Path)
		if urlPath == "/" || under(urlPath, "/api") {
			return
		}
		name := strings.TrimPrefix(urlPath, "/")
		if document, err := fs.ReadFile(files, name+"/index.html"); err == nil {
			WriteHTML(c, http.StatusOK, document)
			c.Abort()
			return
		}
		if isFile(files, name) {
			if under(urlPath, "/assets") {
				// Vite puts a hash of the content in every name here. The CSRF
				// cookie would keep the CDN from storing the file.
				c.Writer.Header().Del("Set-Cookie")
				c.Header("Cache-Control", "public, max-age=31536000, immutable")
			}
			return
		}
		for _, p := range clientPaths {
			if under(urlPath, p) {
				return
			}
		}
		NotFound(c, files)
	}
}

func under(urlPath, prefix string) bool {
	return urlPath == prefix || strings.HasPrefix(urlPath, prefix+"/")
}

func isFile(files fs.FS, name string) bool {
	info, err := fs.Stat(files, name)
	return err == nil && !info.IsDir()
}
