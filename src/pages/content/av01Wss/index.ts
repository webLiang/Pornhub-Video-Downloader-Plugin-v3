/**
 * DO NOT USE import someModule from '...';
 *
 * Chrome content scripts, including MAIN-world scripts, cannot parse a static import.
 * A static import never installs this bridge, so the downloader waits until the
 * init-segment header timeout (15000ms).
 */
import('@src/pages/content/av01Wss/bridge');
