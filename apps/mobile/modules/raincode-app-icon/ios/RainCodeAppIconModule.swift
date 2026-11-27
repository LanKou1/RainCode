import ExpoModulesCore
import UIKit

/// The home screen icon: nil is the primary icon, otherwise an alternate app icon set's name.
public final class RainCodeAppIconModule: Module {
  public func definition() -> ModuleDefinition {
    Name("RainCodeAppIcon")

    AsyncFunction("get") { () -> String? in
      UIApplication.shared.alternateIconName
    }.runOnQueue(.main)

    AsyncFunction("set") { (name: String?, promise: Promise) in
      UIApplication.shared.setAlternateIconName(name) { error in
        if let error {
          promise.reject("ERR_APP_ICON", error.localizedDescription)
        } else {
          promise.resolve(nil)
        }
      }
    }.runOnQueue(.main)
  }
}
