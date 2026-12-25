import AuthenticationServices
import Capacitor
import CryptoKit
import Security

/// Google's installed-app flow. The system browser handles consent; only short-lived Drive
/// access goes to the shared Drive client. The refresh token stays in this phone's Keychain.
@objc(GoogleAuthPlugin)
public class GoogleAuthPlugin: CAPPlugin, CAPBridgedPlugin, ASWebAuthenticationPresentationContextProviding {
    public let identifier = "GoogleAuthPlugin"
    public let jsName = "GoogleAuth"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "token", returnType: CAPPluginReturnPromise)
    ]

    private var session: ASWebAuthenticationSession?
    private var current: (client: String, token: String, until: Date)?
    private let scope = "https://www.googleapis.com/auth/drive.appdata"

    public func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        bridge?.viewController?.view.window ?? ASPresentationAnchor()
    }

    @objc func token(_ call: CAPPluginCall) {
        guard let client = call.getString("clientId"),
              client.range(of: #"^507531909994-[a-z0-9]+\.apps\.googleusercontent\.com$"#, options: .regularExpression) != nil else {
            return call.reject("Missing Google iOS client")
        }
        DispatchQueue.main.async {
            if let current = self.current, current.client == client, current.until > Date() {
                return call.resolve(["token": current.token])
            }
            if let refresh = self.readRefresh(client) {
                self.exchange(call, client, ["grant_type": "refresh_token", "refresh_token": refresh])
            } else {
                self.authorize(call, client)
            }
        }
    }

    private func authorize(_ call: CAPPluginCall, _ client: String) {
        guard call.getBool("interactive") == true else { return call.reject("Sign in again", "NEEDS_SIGN_IN") }
        guard session == nil, let prefix = client.split(separator: ".").first else { return call.reject("Sign-in busy") }
        let scheme = "com.googleusercontent.apps.\(prefix)"
        let redirect = "\(scheme):/oauthredirect"
        let state = UUID().uuidString
        let verifier = UUID().uuidString + UUID().uuidString
        let challenge = Data(SHA256.hash(data: Data(verifier.utf8))).base64EncodedString()
            .replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
        var request = URLComponents(string: "https://accounts.google.com/o/oauth2/v2/auth")
        request?.queryItems = ["client_id": client, "redirect_uri": redirect, "response_type": "code",
            "scope": scope, "state": state, "code_challenge": challenge, "code_challenge_method": "S256",
            "access_type": "offline", "prompt": "consent select_account"].map { URLQueryItem(name: $0.key, value: $0.value) }
        guard let url = request?.url else { return call.reject("Invalid authorization URL") }
        let auth = ASWebAuthenticationSession(url: url, callbackURLScheme: scheme) { callback, _ in
            DispatchQueue.main.async {
                self.session = nil
                guard let callback, callback.scheme == scheme, callback.path == "/oauthredirect",
                      let items = URLComponents(url: callback, resolvingAgainstBaseURL: false)?.queryItems,
                      items.first(where: { $0.name == "state" })?.value == state,
                      let code = items.first(where: { $0.name == "code" })?.value else {
                    return call.reject("Sign-in cancelled", "CANCELLED")
                }
                self.exchange(call, client, ["grant_type": "authorization_code", "code": code,
                    "code_verifier": verifier, "redirect_uri": redirect])
            }
        }
        auth.presentationContextProvider = self
        session = auth
        if !auth.start() {
            session = nil
            call.reject("Cannot open Google")
        }
    }

    private func exchange(_ call: CAPPluginCall, _ client: String, _ fields: [String: String]) {
        guard let url = URL(string: "https://oauth2.googleapis.com/token") else { return call.reject("Invalid URL") }
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        var form = URLComponents()
        form.queryItems = [URLQueryItem(name: "client_id", value: client)] + fields.map { URLQueryItem(name: $0.key, value: $0.value) }
        request.httpBody = form.percentEncodedQuery?.replacingOccurrences(of: "+", with: "%2B").data(using: .utf8)
        URLSession.shared.dataTask(with: request) { data, response, _ in
            DispatchQueue.main.async {
                guard let data, let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
                    return call.reject("Could not reach Google")
                }
                if json["error"] as? String == "invalid_grant", fields["refresh_token"] != nil {
                    SecItemDelete(self.key(client) as CFDictionary)
                    return self.authorize(call, client)
                }
                guard (response as? HTTPURLResponse)?.statusCode == 200, let token = json["access_token"] as? String,
                      let seconds = json["expires_in"] as? Double else { return call.reject("Google authorization failed") }
                if let refresh = json["refresh_token"] as? String {
                    self.storeRefresh(client, refresh)
                }
                self.current = (client, token, Date().addingTimeInterval(seconds - 60))
                call.resolve(["token": token])
            }
        }.resume()
    }

    private func key(_ client: String) -> [String: Any] {
        [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "DilationTimer.GoogleDrive",
         kSecAttrAccount as String: client]
    }

    private func readRefresh(_ client: String) -> String? {
        var query = key(client)
        query[kSecReturnData as String] = true
        var result: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &result) == errSecSuccess,
              let data = result as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }

    private func storeRefresh(_ client: String, _ value: String) {
        var item = key(client)
        item[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        item[kSecValueData as String] = Data(value.utf8)
        if SecItemAdd(item as CFDictionary, nil) == errSecDuplicateItem {
            SecItemUpdate(key(client) as CFDictionary, [kSecValueData as String: Data(value.utf8)] as CFDictionary)
        }
    }
}
