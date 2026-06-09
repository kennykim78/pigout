package com.kennykim78.pigoutapp;

import android.Manifest;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.getcapacitor.PermissionState;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // ★ 플러그인을 브릿지에 등록해야 JS에서 호출 가능합니다
        registerPlugin(MicrophonePermissionPlugin.class);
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
        JSObject response = new JSObject();
        response.put("status", state.toString());
        call.resolve(response);
    }

    @PluginMethod
    public void requestPermission(PluginCall call) {
        requestPermissionForAlias("microphone", call, "microphoneCallback");
    }

    @PermissionCallback
    private void microphoneCallback(PluginCall call) {
        PermissionState state = getPermissionState("microphone");
        JSObject response = new JSObject();
        response.put("status", state.toString());
        call.resolve(response);
    }
}
