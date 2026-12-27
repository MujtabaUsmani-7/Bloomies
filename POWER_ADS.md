# Website power-up breaks

The Cloudflare game and its Blogger embed share the same origin check in public/config.js. The app signals a break after a successful consumption only. Other hosts and portal builds keep their usual behavior.

The default is a local, dismissible three-second Musta Creations promotion. It uses no third-party inventory and earns no ad revenue. The Blogger banners are independent.

## Enabling paid inventory

1. Check H5 Games Ads access and approval for the game host in AdSense. A Blogger banner publisher ID alone does not establish H5 access. See [Google's application guide](https://support.google.com/adsense/answer/1705831).
2. Configure the applicable consent flow in the game frame before loading the provider. The parent page's Adsterra settings do not configure Google consent.
3. Supply the approved ca-pub ID in h5Client in public/config.js. Confirm availability in a test environment with the provider's test mode before a production deployment. See the [Ad Placement API](https://developers.google.com/ad-placement/apis).
4. A ready provider receives one pause placement per successful use. It controls fill, frequency, length and dismissal. Unavailable or unfilled placements fall back to the house promotion.

## Regression test

Run npm run build:all and python scripts/test-power-ads.py. The test serves the ZIP from memory, intercepts network requests and uses a simulated provider. It never requests live ad inventory.
