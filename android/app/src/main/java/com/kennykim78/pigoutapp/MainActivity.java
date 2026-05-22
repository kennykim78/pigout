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

        // [Phase 3: Code] @senior-coder: AdMob 초기화가 메인 스레드를 차단하여 
        // "System UI isn't responding" (ANR) 오류가 발생하는 것을 방지하기 위해 백그라운드 스레드에서 실행합니다.
        new Thread(() -> {
            // AdMob 테스트 기기 등록 (DEVICE_ID_EMULATOR는 SDK 23.0.0+에서 삭제됨)
            List<String> testDeviceIds = Collections.emptyList();
            RequestConfiguration configuration =
                new RequestConfiguration.Builder().setTestDeviceIds(testDeviceIds).build();
            MobileAds.setRequestConfiguration(configuration);

            // AdMob SDK 초기화
            MobileAds.initialize(this, initializationStatus -> {
            });
        }).start();
    }
}
