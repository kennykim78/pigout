package com.kennykim78.pigoutapp;

import android.Manifest;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.PermissionState;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
    }
}

@CapacitorPlugin(
    name = "MicrophonePermission",
    permissions = {
        @Permission(
            strings = { Manifest.permission.RECORD_AUDIO },
            alias = "microphone"
        )
    }
)
class MicrophonePermissionPlugin extends Plugin {
    @PluginMethod
    public void checkPermission(PluginCall call) {
        PermissionState state = getPermissionState("microphone");
        com.getcapacitor.JSObject response = new com.getcapacitor.JSObject();
        response.put("status", state.toString());
        call.resolve(response);
    }

    @PluginMethod
    public void requestPermission(PluginCall call) {
        requestPermissionForAlias("microphone", call, "microphoneCallback");
    }

    @com.getcapacitor.annotation.PermissionCallback
    private void microphoneCallback(PluginCall call) {
        PermissionState state = getPermissionState("microphone");
        com.getcapacitor.JSObject response = new com.getcapacitor.JSObject();
        response.put("status", state.toString());
        call.resolve(response);
    }
}
