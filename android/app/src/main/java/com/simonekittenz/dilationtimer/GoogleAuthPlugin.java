package com.simonekittenz.dilationtimer;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.IntentSender;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.Scope;
import java.util.Collections;

/**
 * Gets a short-lived access token for the app's own hidden folder in the person's Google Drive, so the web part of the app can
 * keep the sync files there (see docs/sync.md). The app never sees the person's Google password and never asks for access to
 * the rest of their Drive: only the "app data folder" scope. The first time, Google asks which account and for permission;
 * after that the token comes back without any screen, until the person takes the permission away.
 */
@CapacitorPlugin(name = "GoogleAuth", requestCodes = { GoogleAuthPlugin.REQUEST_AUTHORIZE })
public class GoogleAuthPlugin extends Plugin {

    static final int REQUEST_AUTHORIZE = 7411;
    private static final String DRIVE_APP_DATA = "https://www.googleapis.com/auth/drive.appdata";

    /** The call that is waiting for the person to answer Google's screen. */
    private String waitingCallId;

    private AuthorizationRequest request() {
        return AuthorizationRequest.builder()
            .setRequestedScopes(Collections.singletonList(new Scope(DRIVE_APP_DATA)))
            .build();
    }

    /**
     * `interactive`: the person asked for this (a tap), so Google's screen may be shown. Without it, a missing permission is
     * reported as NEEDS_SIGN_IN and nothing is shown, so a sync in the background never pops anything up.
     */
    @PluginMethod
    public void token(PluginCall call) {
        boolean interactive = Boolean.TRUE.equals(call.getBoolean("interactive", false));
        Identity.getAuthorizationClient(getActivity())
            .authorize(request())
            .addOnSuccessListener(result -> {
                if (!result.hasResolution()) {
                    resolveWith(call, result);
                } else if (!interactive) {
                    call.reject("Sign in to Google again", "NEEDS_SIGN_IN");
                } else {
                    askPerson(call, result.getPendingIntent());
                }
            })
            .addOnFailureListener(error ->
                call.reject("Google sign-in is not available on this phone", "NO_PLAY_SERVICES", error)
            );
    }

    private void askPerson(PluginCall call, PendingIntent pending) {
        try {
            getBridge().saveCall(call);
            waitingCallId = call.getCallbackId();
            getActivity().startIntentSenderForResult(pending.getIntentSender(), REQUEST_AUTHORIZE, null, 0, 0, 0);
        } catch (IntentSender.SendIntentException error) {
            finish(call, null, "Google's sign-in screen could not be opened", "FAILED");
        }
    }

    @Override
    protected void handleOnActivityResult(int requestCode, int resultCode, Intent data) {
        super.handleOnActivityResult(requestCode, resultCode, data);
        if (requestCode != REQUEST_AUTHORIZE || waitingCallId == null) return;
        PluginCall call = getBridge().getSavedCall(waitingCallId);
        waitingCallId = null;
        if (call == null) return;
        if (resultCode != Activity.RESULT_OK) {
            finish(call, null, "The sign-in was cancelled", "CANCELLED");
            return;
        }
        try {
            AuthorizationResult result = Identity.getAuthorizationClient(getActivity()).getAuthorizationResultFromIntent(data);
            finish(call, result.getAccessToken(), null, null);
        } catch (ApiException error) {
            finish(call, null, "The sign-in did not work", "FAILED");
        }
    }

    private void resolveWith(PluginCall call, AuthorizationResult result) {
        finish(call, result.getAccessToken(), null, null);
    }

    private void finish(PluginCall call, String token, String problem, String code) {
        if (token == null) {
            call.reject(problem, code);
        } else {
            JSObject answer = new JSObject();
            answer.put("token", token);
            call.resolve(answer);
        }
        getBridge().releaseCall(call);
    }
}
