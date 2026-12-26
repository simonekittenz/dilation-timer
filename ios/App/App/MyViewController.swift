import UIKit
import Capacitor

/// Capacitor's view controller, with our own native plugin registered on it.
class MyViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(AudioDuckingPlugin())
        bridge?.registerPluginInstance(SessionNoticePlugin())
        bridge?.registerPluginInstance(PurchasesPlugin())
        bridge?.registerPluginInstance(ICloudSyncPlugin())
        bridge?.registerPluginInstance(GoogleAuthPlugin())
        bridge?.registerPluginInstance(SaveCsvPlugin())
        bridge?.registerPluginInstance(DeviceMetricsPlugin())
    }
}
