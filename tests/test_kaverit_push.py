"""Invites as phone notifications (#367), from public/kaverit.js. The switch for them left the shelf
with #1024 (nobody sends invites any more); a phone that has them on is still kept up to date. Headless Chromium has no push service, so the page's
`pushManager` and notification permission are stubbed; the server side is
tests/server/push.test.mjs and the service worker's part tests/server/sw_push.test.mjs."""

import json
import re

from test_kaverit import A, B, phones  # noqa: F401  (the fixture)

ENDPOINT = "https://fcm.googleapis.com/fcm/send/testi"

# The phone's push subscription and permission, kept across reloads in sessionStorage as the browser
# keeps them. `__perm` is what the permission prompt answers.
STUB = """
(() => {
  let perm = sessionStorage.getItem('perm') || 'default';
  const made = () => ({ endpoint: %s, unsubscribe: async () => { sub = null; sessionStorage.removeItem('sub'); return true; } });
  let sub = sessionStorage.getItem('sub') ? made() : null;
  window.__perm = 'granted';
  const pm = {
    getSubscription: async () => sub,
    subscribe: async (o) => {
      window.__key = Array.from(new Uint8Array(o.applicationServerKey));
      window.__visible = o.userVisibleOnly;
      sub = made();
      sessionStorage.setItem('sub', 1);
      return sub;
    },
  };
  Object.defineProperty(ServiceWorkerRegistration.prototype, 'pushManager', { get: () => pm });
  Object.defineProperty(Notification, 'permission', { get: () => perm });
  Notification.requestPermission = async () => { perm = window.__perm; sessionStorage.setItem('perm', perm); return perm; };
  window.__setPerm = (p) => { perm = p; };
})();
""" % json.dumps(ENDPOINT)


def friends_page(phones):
    phones.api.names.update({A: "Aino", B: "Bertta"})
    calls = []

    def push(route):
        req = route.request
        calls.append((req.method, json.loads(req.post_data or "{}")))
        route.fulfill(status=200, content_type="application/json", body='{"ok":true}')

    page = phones("Bertta", None, player=B)
    page.context.route(re.compile(r".*/api/push$"), push)
    page.context.add_init_script(STUB)
    page.goto(phones.site.url + "#/kaverit")
    page.reload()
    page.wait_for_selector(".friends-none")
    return page, calls


def test_the_friends_page_offers_no_notifications(phones):
    page, calls = friends_page(phones)
    assert "Ilmoitukset" not in page.locator("main").inner_text()
    assert calls == []
    assert page.errors == []


def test_notifications_turn_on_and_off(phones):
    page, calls = friends_page(phones)
    assert page.evaluate("AiPelitKaverit.push.set(true)")["state"] == "on"
    assert calls == [("POST", {"player": B, "endpoint": ENDPOINT})]
    # Subscribed with the server's public key, for notifications the phone shows.
    key = page.evaluate("window.__key")
    assert len(key) == 65 and key[0] == 4
    assert page.evaluate("window.__visible") is True
    assert page.evaluate("AiPelitKaverit.push.set(false)")["state"] == "off"
    assert calls[-1] == ("DELETE", {"player": B, "endpoint": ENDPOINT})


def test_a_failed_first_telling_is_tried_again_on_the_next_page(phones):
    page, calls = friends_page(phones)
    fail = lambda route: route.fulfill(status=500, body="{}")  # noqa: E731
    page.context.route(re.compile(r".*/api/push$"), fail)
    assert page.evaluate("AiPelitKaverit.push.set(true)")["ok"] is False
    assert calls == []
    page.context.unroute(re.compile(r".*/api/push$"), fail)
    page.reload()
    page.wait_for_function("localStorage.getItem('ai-pelit:_kaverit:ilmoitukset') === JSON.stringify(new Date().toISOString().slice(0, 10))")
    assert calls[-1] == ("POST", {"player": B, "endpoint": ENDPOINT})
