import Foundation
import Capacitor
import WidgetKit

// 앱(JS)에서 넘긴 장부 목록 JSON을 App Group 공유 저장소에 쓰고 위젯을 새로고침한다.
// 위젯(ExpenseWidget)이 같은 App Group의 "widgetLedgers" 키를 읽는다.
@objc(WidgetBridgePlugin)
public class WidgetBridgePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "WidgetBridgePlugin"
    public let jsName = "WidgetBridge"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "setLedgers", returnType: CAPPluginReturnPromise)
    ]

    static let appGroupId = "group.com.simplebudget.app"
    static let ledgersKey = "widgetLedgers"

    @objc func setLedgers(_ call: CAPPluginCall) {
        let json = call.getString("json") ?? "[]"
        if let defaults = UserDefaults(suiteName: WidgetBridgePlugin.appGroupId) {
            defaults.set(json, forKey: WidgetBridgePlugin.ledgersKey)
        }
        if #available(iOS 14.0, *) {
            WidgetCenter.shared.reloadAllTimelines()
        }
        call.resolve()
    }
}
