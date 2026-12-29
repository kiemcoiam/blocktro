import Capacitor
import Foundation
import GameKit
import UIKit

@objc(GameCenterPlugin)
public class GameCenterPlugin: CAPPlugin, CAPBridgedPlugin, GKGameCenterControllerDelegate {
    public let identifier = "GameCenterPlugin"
    public let jsName = "GameCenter"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "authenticate", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "submitScore", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openLeaderboard", returnType: CAPPluginReturnPromise)
    ]

    @objc public func authenticate(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let localPlayer = GKLocalPlayer.local
            if localPlayer.isAuthenticated {
                call.resolve([
                    "authenticated": true,
                    "playerId": localPlayer.teamPlayerID,
                    "alias": localPlayer.alias
                ])
                return
            }

            var resolved = false
            localPlayer.authenticateHandler = { [weak self] viewController, error in
                if let vc = viewController {
                    self?.bridge?.viewController?.present(vc, animated: true)
                    return
                }
                guard !resolved else { return }
                resolved = true
                if error != nil || !localPlayer.isAuthenticated {
                    call.resolve(["authenticated": false])
                } else {
                    call.resolve([
                        "authenticated": true,
                        "playerId": localPlayer.teamPlayerID,
                        "alias": localPlayer.alias
                    ])
                }
            }
        }
    }

    @objc public func submitScore(_ call: CAPPluginCall) {
        guard let leaderboardId = call.getString("leaderboardId"), !leaderboardId.isEmpty else {
            call.resolve(["submitted": false])
            return
        }
        let score = call.getInt("score") ?? 0
        guard score > 0, GKLocalPlayer.local.isAuthenticated else {
            call.resolve(["submitted": false])
            return
        }

        GKLeaderboard.submitScore(
            score,
            context: 0,
            player: GKLocalPlayer.local,
            leaderboardIDs: [leaderboardId]
        ) { error in
            call.resolve(["submitted": error == nil])
        }
    }

    @objc public func openLeaderboard(_ call: CAPPluginCall) {
        let leaderboardId = call.getString("leaderboardId")
        DispatchQueue.main.async {
            guard GKLocalPlayer.local.isAuthenticated,
                  let rootVC = self.bridge?.viewController else {
                call.resolve(["opened": false])
                return
            }
            let gcVC: GKGameCenterViewController
            if let id = leaderboardId, !id.isEmpty {
                gcVC = GKGameCenterViewController(
                    leaderboardID: id,
                    playerScope: .global,
                    timeScope: .allTime
                )
            } else {
                gcVC = GKGameCenterViewController(state: .leaderboards)
            }
            gcVC.gameCenterDelegate = self
            rootVC.present(gcVC, animated: true) {
                call.resolve(["opened": true])
            }
        }
    }

    public func gameCenterViewControllerDidFinish(_ gameCenterViewController: GKGameCenterViewController) {
        gameCenterViewController.dismiss(animated: true)
    }
}
