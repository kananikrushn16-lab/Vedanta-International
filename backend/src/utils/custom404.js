export function renderCustom404Page(requestedPath = '') {
  const safePath = String(requestedPath || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .slice(0, 120);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>404 — Page Not Found | Vedanta International</title>
  <meta name="robots" content="noindex, follow">
  <meta name="description" content="The requested page could not be found on Vedanta International. Browse Home, About Us, Products, Blog, or Contact Us.">
  <link rel="icon" type="image/svg+xml" href="/assets/images/favicon.svg">
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      background: linear-gradient(180deg, #EAF6FE 0%, #FFFFFF 55%, #F2F9FF 100%);
      color: #0B3765;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
    }
    header {
      background: #0B3765;
      color: #FFFFFF;
      padding: 16px 24px;
      box-shadow: 0 2px 12px rgba(11, 55, 101, 0.14);
    }
    .hdr-inner {
      max-width: 1180px;
      margin: 0 auto;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .brand {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      color: #FFFFFF;
      text-decoration: none;
      font-weight: 800;
      font-size: 18px;
      letter-spacing: 0.4px;
    }
    .brand-mark {
      width: 34px;
      height: 34px;
      border-radius: 9px;
      background: #078BC7;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-weight: 900;
      color: #FFFFFF;
    }
    nav {
      display: flex;
      flex-wrap: wrap;
      gap: 16px;
    }
    nav a {
      color: #E2F2FC;
      text-decoration: none;
      font-size: 14px;
      font-weight: 600;
    }
    nav a:hover { color: #FFFFFF; text-decoration: underline; }
    main {
      flex: 1;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 48px 20px;
    }
    .card {
      max-width: 680px;
      width: 100%;
      background: #FFFFFF;
      border: 1px solid #BCE5F9;
      border-radius: 20px;
      padding: 42px 32px;
      text-align: center;
      box-shadow: 0 18px 40px rgba(7, 139, 199, 0.10);
    }
    .code {
      display: inline-block;
      background: #DDF3FF;
      color: #078BC7;
      font-weight: 800;
      font-size: 14px;
      letter-spacing: 1px;
      padding: 6px 16px;
      border-radius: 999px;
      margin-bottom: 14px;
    }
    h1 {
      margin: 0 0 12px;
      font-size: clamp(28px, 4.5vw, 42px);
      line-height: 1.15;
      color: #0B3765;
    }
    p {
      margin: 0 auto 24px;
      max-width: 500px;
      color: #315777;
      font-size: 15.5px;
      line-height: 1.65;
    }
    .path {
      display: inline-block;
      margin-bottom: 24px;
      padding: 6px 12px;
      border-radius: 8px;
      background: #F4F9FD;
      border: 1px solid #D5E8F5;
      color: #315777;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12.5px;
      word-break: break-all;
    }
    .links {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 10px;
    }
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 11px 18px;
      border-radius: 10px;
      font-size: 14px;
      font-weight: 700;
      text-decoration: none;
      transition: transform 0.15s ease, background 0.15s ease;
    }
    .btn:hover { transform: translateY(-1px); }
    .btn-primary {
      background: #078BC7;
      color: #FFFFFF;
    }
    .btn-primary:hover { background: #0B3765; }
    .btn-outline {
      background: #FFFFFF;
      color: #0B3765;
      border: 1.5px solid #65C9F2;
    }
    .btn-outline:hover { background: #DDF3FF; }
    footer {
      background: #0B3765;
      color: #CFE6F7;
      text-align: center;
      padding: 18px 20px;
      font-size: 13px;
    }
  </style>
</head>
<body>
  <header>
    <div class="hdr-inner">
      <a href="/" class="brand">
        <span class="brand-mark">V</span>
        <span>VEDANTA <span style="color:#65C9F2;">INTERNATIONAL</span></span>
      </a>
      <nav aria-label="Main Navigation">
        <a href="/">Home</a>
        <a href="/about.html">About Us</a>
        <a href="/product.html">Products</a>
        <a href="/blog.html">Blog</a>
        <a href="/contact.html">Contact Us</a>
      </nav>
    </div>
  </header>
  <main>
    <div class="card">
      <span class="code">ERROR 404</span>
      <h1>Page Not Found</h1>
      <p>Sorry, the page you are looking for does not exist or may have been moved. Use the links below to explore our Indian spices, rice, and pulses export catalog or contact our trade desk.</p>
      ${safePath ? `<div class="path">${safePath}</div>` : ''}
      <div class="links">
        <a href="/" class="btn btn-primary">Go to Home</a>
        <a href="/about.html" class="btn btn-outline">About Us</a>
        <a href="/product.html" class="btn btn-outline">Products</a>
        <a href="/blog.html" class="btn btn-outline">Blog</a>
        <a href="/contact.html" class="btn btn-outline">Contact Us</a>
      </div>
    </div>
  </main>
  <footer>
    &copy; ${new Date().getFullYear()} Vedanta International &bull; Indian Import &amp; Export Company &bull; info@vedantainternational.com
  </footer>
</body>
</html>`;
}
