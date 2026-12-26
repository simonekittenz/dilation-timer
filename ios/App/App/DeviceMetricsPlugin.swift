import Capacitor
import Foundation

/// The hardware model (e.g. iPhone16,2), never the name the owner gave their phone.
@objc(DeviceMetricsPlugin)
public class DeviceMetricsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "DeviceMetricsPlugin"
    public let jsName = "DeviceMetrics"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "info", returnType: CAPPluginReturnPromise)
    ]

    @objc func info(_ call: CAPPluginCall) {
        let system = ProcessInfo.processInfo.operatingSystemVersion
        var result = [
            "manufacturer": "Apple",
            "brand": "Apple",
            "systemVersion": "\(system.majorVersion).\(system.minorVersion).\(system.patchVersion)"
        ]
        #if targetEnvironment(simulator)
        result["model"] = ProcessInfo.processInfo.environment["SIMULATOR_MODEL_IDENTIFIER"]
        #else
        var hardware = utsname()
        if uname(&hardware) == 0 {
            result["model"] = withUnsafeBytes(of: hardware.machine) {
                String(decoding: $0.prefix { $0 != 0 }, as: UTF8.self)
            }
        }
        #endif
        result["version"] = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String
        result["build"] = Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String
        call.resolve(result)
    }
}
