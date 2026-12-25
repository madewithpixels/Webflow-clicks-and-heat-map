"""Read-only crawl of the chosen madewithpixels release. Uses normal HTTPS validation."""
import argparse
import json
import re
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit


STAGING = 'https://madewithpixels-dev.webflow.io'
LIVE = 'https://www.madewithpixels.co.uk'
APEX = 'https://madewithpixels.co.uk'
UTILITY = {'/contact-success', '/estimate-consultation-success', '/style-guide'}
ENQUIRY_FORMS = {'/': ('Email Form', '/contact-success'),
                 '/estimate': ('Estimate Tool Form', '/estimate-consultation-success')}


def origin(url):
    parts = urlsplit(url)
    return f'{parts.scheme}://{parts.netloc}'


class SiteRedirects(urllib.request.HTTPRedirectHandler):
    def __init__(self, origins):
        self.origins = origins

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if origin(newurl) not in self.origins:
            raise urllib.error.HTTPError(req.full_url, code, msg, headers, fp)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def fetch(url, origins):
    opener = urllib.request.build_opener(SiteRedirects(origins))
    request = urllib.request.Request(url, headers={'User-Agent': 'MWP-read-only-launch-audit/1'})
    try:
        with opener.open(request, timeout=12) as response:
            return response.status, response.url, response.headers, response.read().decode('utf-8', 'replace')
    except urllib.error.HTTPError as error:
        return error.code, error.url, error.headers, ''


class Page(HTMLParser):
    def __init__(self, url, html, headers):
        super().__init__()
        self.url = url
        self.canonicals = []
        self.robots = [headers.get('X-Robots-Tag', '')]
        self.links = set()
        self.forms = set()
        self.named_forms = {}
        self.script_urls = set()
        self.localdev = False
        self.feed(html)

    def handle_starttag(self, tag, attributes):
        attrs = {key: value or '' for key, value in attributes}
        if tag == 'link' and 'canonical' in attrs.get('rel', '').lower().split():
            self.canonicals.append(attrs.get('href', ''))
        if tag == 'meta' and attrs.get('name', '').lower() in ('robots', 'googlebot'):
            self.robots.append(attrs.get('content', ''))
        if tag == 'script' and attrs.get('src'):
            script = urljoin(self.url, attrs['src'])
            self.script_urls.add(script)
            self.localdev |= 'localdev-' in urlsplit(script).path.lower()
        if tag == 'a' and attrs.get('href') and not attrs['href'].startswith('#'):
            self.links.add(urljoin(self.url, attrs['href']))
        if tag == 'form':
            destination = attrs.get('data-redirect')
            resolved = urljoin(self.url, destination) if destination else None
            if resolved:
                self.forms.add(resolved)
            if attrs.get('data-name'):
                self.named_forms.setdefault(attrs['data-name'], []).append(resolved)

    @property
    def noindex(self):
        return any(re.search(r'\b(?:noindex|none)\b', value, re.I) for value in self.robots)


def audit(target, require_estimate, redirects, require_confirmation_seo=False):
    live = target == 'live'
    check_confirmation_seo = live or require_confirmation_seo
    base = LIVE if live else STAGING
    origins = {LIVE, APEX} if live else {STAGING}
    problems = []
    notes = []

    def read(url):
        try:
            return fetch(url, origins)
        except (urllib.error.URLError, TimeoutError) as error:
            problems.append(f'{url}: {error}')
            return 0, url, {}, ''

    def check_redirect(source, destination, label):
        try:
            status, _, headers, _ = fetch(source, set())
        except (urllib.error.URLError, TimeoutError) as error:
            problems.append(f'{label}: {error}')
            return
        location = headers.get('Location', '')
        if status not in (301, 308) or urljoin(source, location) != destination:
            problems.append(f'{label}: expected permanent redirect to {destination}, got {status} {location}')
        else:
            notes.append(f'{label} returns {status} to {destination}')

    if live:
        for path in ('/', '/privacy-policy?launch-check=1'):
            check_redirect(APEX + path, LIVE + path, f'Apex {path}')

    robots_status, _, _, robots = read(base + '/robots.txt')
    sitemap_status, _, _, sitemap = read(base + '/sitemap.xml')
    urls = set()
    if sitemap_status == 200:
        try:
            urls = {e.text.strip() for e in ET.fromstring(sitemap).iter() if e.tag.endswith('}loc') and e.text}
        except ET.ParseError as error:
            problems.append(f'Sitemap is not valid XML: {error}')
    if robots_status != 200:
        problems.append(f'robots.txt returned {robots_status or "a transport error"}')
    elif live == bool(re.search(r'^\s*Disallow:\s*/\s*(?:#.*)?$', robots, re.I | re.M)):
        problems.append(f'Unexpected root crawl rule for {target}')
    if not urls:
        problems.append('Sitemap contained no readable URLs')
        return problems, notes

    listed = {urlsplit(url).path or '/' for url in urls if origin(url) == base}
    for url in sorted(urls):
        if origin(url) != base:
            problems.append(f'Sitemap URL uses another host: {url}')
    required = {'/', '/privacy-policy'}
    if require_estimate:
        required.add('/estimate')
    for path in sorted(required - listed):
        problems.append(f'Required page missing from sitemap: {path}')
    for path in sorted(UTILITY & listed):
        message = f'Utility URL in sitemap: {path}'
        (problems if check_confirmation_seo and path != '/style-guide' else notes).append(message)

    def check_page(path):
        status, url, headers, html = read(base + path)
        return path, status, url, Page(url, html, headers)

    with ThreadPoolExecutor(max_workers=6) as pool:
        pages = list(pool.map(check_page, sorted(listed | required)))
        n_localdev = 0
        destinations = set()
        known = {path for path, status, _, _ in pages if status == 200}
        for path, status, url, page in pages:
            if status != 200 or urlsplit(url).path != path:
                problems.append(f'Sitemap or required page {path}: {status}, final path {urlsplit(url).path}')
                continue
            n_localdev += int(page.localdev)
            if live and path not in UTILITY and (page.noindex or not page.canonicals or
                    [value.rstrip('/') for value in page.canonicals] != [(base + path).rstrip('/')]):
                problems.append(f'Indexing or canonical mismatch at {path}')
            if live and any(origin(script) == STAGING for script in page.script_urls):
                problems.append(f'Public page {path} loads a script from staging')
            if check_confirmation_seo and path in ENQUIRY_FORMS:
                name, destination = ENQUIRY_FORMS[path]
                if page.named_forms.get(name) != [base + destination]:
                    problems.append(f'Expected exactly one {name} at {path} redirecting to {destination}')
                else:
                    notes.append(f'{name} at {path} redirects to {destination}')
            for link in page.links | page.forms:
                if live and origin(link) == STAGING:
                    problems.append(f'Public page {path} links to staging: {urlsplit(link).path}')
                elif origin(link) == base:
                    destinations.add(urlsplit(link).path or '/')
        confirmations = set()
        if check_confirmation_seo:
            confirmations.add('/contact-success')
            if require_estimate or '/estimate' in listed:
                confirmations.add('/estimate-consultation-success')
        missing = sorted((destinations - known) | confirmations)
        for path, status, _, page in pool.map(check_page, missing):
            if status != 200:
                problems.append(f'Internal link/form destination {path}: {status}')
            elif check_confirmation_seo and path in (UTILITY - {'/style-guide'}):
                if urlsplit(page.url).path != path or not page.noindex:
                    problems.append(f'Form confirmation page must return 200 at {path} with noindex')
                elif path not in listed:
                    notes.append(f'Form confirmation {path} returns 200 with noindex and is outside the sitemap')
    if n_localdev:
        (problems if live else notes).append(f'LocalDev script present on {n_localdev} reviewed pages')
    notes.append(f'{len(listed)} sitemap URLs, {len(known)} pages returned 200, {len(destinations)} distinct internal destinations')
    missing_status, _, _, _ = read(base + '/launch-audit-missing-5c3e11')
    if missing_status != 404:
        problems.append(f'Missing-page check returned {missing_status}')
    for old, new in redirects.items():
        check_redirect(base + old, base + new, f'Legacy path {old}')
    return sorted(set(problems)), notes


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('target', choices=['staging', 'live'])
    parser.add_argument('--require-estimate', action='store_true')
    parser.add_argument('--require-confirmation-seo', action='store_true',
                        help='Check that the form confirmation pages are reachable, noindex and outside the sitemap on staging too.')
    parser.add_argument('--redirects', type=Path, help='JSON object of approved old paths and their expected new paths.')
    args = parser.parse_args()
    redirects = json.loads(args.redirects.read_text()) if args.redirects else {}
    if not isinstance(redirects, dict) or any(not isinstance(p, str) or not p.startswith('/') or p.startswith('//')
                                             for pair in redirects.items() for p in pair):
        parser.error('Redirect entries must contain paths beginning with a single slash.')
    problems, notes = audit(args.target, args.require_estimate, redirects, args.require_confirmation_seo)
    print(json.dumps({'target': args.target, 'problems': problems, 'notes': notes}, indent=2))
    raise SystemExit(bool(problems))
