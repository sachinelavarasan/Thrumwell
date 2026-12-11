/**
 * Health Connect opens the app with a "show privacy policy" intent
 * (androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE up to Android 13,
 * android.intent.action.VIEW_PERMISSION_USAGE from Android 14). Those intents
 * carry no URL, so the router would just open the home screen. This plugin
 * gives such intents the `thrumwell://about/privacy` deep link before React
 * Native reads the intent, so the in-app privacy policy opens instead.
 *
 * The manifest side (intent filter + activity alias) comes from the
 * react-native-health-connect plugin; this one only patches MainActivity.kt.
 */
const { withMainActivity } = require('@expo/config-plugins');

const MARKER = '// thrumwell: health-connect-rationale';

const HELPER = `
  ${MARKER}
  private fun routeHealthConnectRationale(intent: android.content.Intent?) {
    val action = intent?.action ?: return
    if (action == "androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE" ||
        action == "android.intent.action.VIEW_PERMISSION_USAGE") {
      intent.data = android.net.Uri.parse("thrumwell://about/privacy")
    }
  }

  override fun onNewIntent(intent: android.content.Intent) {
    routeHealthConnectRationale(intent)
    super.onNewIntent(intent)
  }
`;

function patch(src) {
  if (src.includes(MARKER)) return src;
  if (src.includes('override fun onNewIntent')) {
    throw new Error('with-health-connect-rationale: MainActivity already overrides onNewIntent; merge by hand.');
  }
  const onCreate = /override fun onCreate\(savedInstanceState: Bundle\?\) \{\n/;
  if (!onCreate.test(src)) throw new Error('with-health-connect-rationale: onCreate not found in MainActivity.kt');
  let out = src.replace(onCreate, (m) => `${m}    routeHealthConnectRationale(intent)\n`);
  const lastBrace = out.lastIndexOf('}');
  out = `${out.slice(0, lastBrace)}${HELPER}}\n`;
  return out;
}

module.exports = function withHealthConnectRationale(config) {
  return withMainActivity(config, (cfg) => {
    if (cfg.modResults.language !== 'kt') {
      throw new Error('with-health-connect-rationale: expected a Kotlin MainActivity');
    }
    cfg.modResults.contents = patch(cfg.modResults.contents);
    return cfg;
  });
};

module.exports.patch = patch;
