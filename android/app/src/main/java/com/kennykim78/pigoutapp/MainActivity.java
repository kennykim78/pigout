package com.kennykim78.pigoutapp;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.RequestConfiguration;
import java.util.Collections;
import java.util.List;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // AdMob 테스트 기기 등록
        // RequestConfiguration.DEVICE_ID_EMULATOR는 SDK 23.0.0 이상에서 삭제되었습니다.
        // 에뮬레이터는 자동으로 테스트 기기로 인식됩니다. 
        // 실제 기기를 테스트 기기로 추가하려면 logcat에서 테스트 기기 ID를 확인하여 리스트에 추가하세요.
        List<String> testDeviceIds = Collections.emptyList();
        RequestConfiguration configuration =
            new RequestConfiguration.Builder().setTestDeviceIds(testDeviceIds).build();
        MobileAds.setRequestConfiguration(configuration);

        // AdMob SDK 초기화
        MobileAds.initialize(this, initializationStatus -> {
        });
    }
}
