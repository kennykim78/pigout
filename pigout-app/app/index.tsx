/**
 * PigOut Hybrid App - WebView 기반 메인 화면
 *
 * 웹 앱을 그대로 로드하며, 네이티브 기능(광고, 알림 등)은 브릿지를 통해 연동합니다.
 *
 * [브릿지 메시지 타입]
 * - SHOW_REWARDED_AD: 보상형 광고 표시 요청
 * - REGISTER_PUSH: 푸시 알림 등록 요청
 * - HAPTIC_FEEDBACK: 햅틱 피드백 요청
 * - GET_DEVICE_INFO: 디바이스 정보 요청
 */
import { useRef, useState, useCallback, useEffect } from "react";
import {
  View,
  StyleSheet,
  BackHandler,
  Platform,
  ActivityIndicator,
  Text,
  Alert,
} from "react-native";
import { WebView, WebViewMessageEvent } from "react-native-webview";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import Constants from "expo-constants";
import { LinearGradient } from "expo-linear-gradient";
import {
  RewardedInterstitialAd,
  RewardedAdEventType,
  TestIds,
  AdEventType,
} from "react-native-google-mobile-ads";

// ===== 설정 =====
// 🔧 로컬 개발 모드: Expo Go에서 로컬 Vite 서버 + 로컬 백엔드 사용
const WEB_URL = "http://192.168.0.4:5173"; // 로컬 Vite 개발 서버
// 운영 서버 사용 시 아래 주석 해제
// const WEB_URL = "https://pigout.vercel.app";

// 피그아웃 브랜드 컬러
const COLORS = {
  black: "#000000",
  white: "#FFFFFF",
  primaryRed: "#E53935",
  gray: "#999999",
};

// ===== AdMob 설정 =====
const REWARDED_INTERSTITIAL_UNIT_ID = __DEV__
  ? TestIds.REWARDED_INTERSTITIAL
  : "ca-app-pub-1584652684739090/4014958744";

// 모듈 레벨에서 광고 인스턴스 생성 (싱글톤)
const rewardedInterstitial = RewardedInterstitialAd.createForAdRequest(
  REWARDED_INTERSTITIAL_UNIT_ID,
  { requestNonPersonalizedAdsOnly: false },
);

// ===== 브릿지 메시지 타입 정의 =====
interface BridgeMessage {
  type: string;
  payload?: any;
}

export default function WebViewScreen() {
  const webViewRef = useRef<WebView>(null);
  const insets = useSafeAreaInsets();
  const [isLoading, setIsLoading] = useState(true);
  const [canGoBack, setCanGoBack] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [adLoaded, setAdLoaded] = useState(false);
  const adPayloadRef = useRef<any>(null);

  const [currentUrl, setCurrentUrl] = useState(WEB_URL);

  // ===== 보상형 전면광고 사전 로드 =====
  useEffect(() => {
    const unsubscribeLoaded = rewardedInterstitial.addAdEventListener(
      RewardedAdEventType.LOADED,
      () => {
        console.log("[Ad] 보상형 전면광고 로드 완료");
        setAdLoaded(true);
      },
    );
    const unsubscribeEarned = rewardedInterstitial.addAdEventListener(
      RewardedAdEventType.EARNED_REWARD,
      (reward) => {
        console.log("[Ad] 보상 획득:", reward);
        const payload = adPayloadRef.current;
        sendMessageToWeb({
          type: "AD_REWARD_EARNED",
          payload: { rewardType: payload?.rewardType || "food_detail_access" },
        });
      },
    );
    const unsubscribeClosed = rewardedInterstitial.addAdEventListener(
      AdEventType.CLOSED,
      () => {
        console.log("[Ad] 광고 닫힘 — 다음 광고 사전 로드");
        setAdLoaded(false);
        rewardedInterstitial.load();
      },
    );
    const unsubscribeError = rewardedInterstitial.addAdEventListener(
      AdEventType.ERROR,
      (error) => {
        console.warn("[Ad] 광고 로드 실패:", error);
        setAdLoaded(false);
      },
    );

    rewardedInterstitial.load();

    return () => {
      unsubscribeLoaded();
      unsubscribeEarned();
      unsubscribeClosed();
      unsubscribeError();
    };
    // sendMessageToWeb은 아래에서 정의되므로 의존성 배열에서 제외
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ===== 안드로이드 뒤로가기 버튼 처리 =====
  useEffect(() => {
    if (Platform.OS !== "android") return;

    const backHandler = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        if (canGoBack && webViewRef.current) {
          webViewRef.current.goBack();
          return true;
        }
        return false;
      },
    );

    return () => backHandler.remove();
  }, [canGoBack]);

  // ===== 앱 -> 웹 메시지 전송 =====
  const sendMessageToWeb = useCallback((message: BridgeMessage) => {
    if (webViewRef.current) {
      const script = `
        (function() {
          window.dispatchEvent(new CustomEvent('nativeMessage', {
            detail: ${JSON.stringify(message)}
          }));
        })();
        true;
      `;
      webViewRef.current.injectJavaScript(script);
      console.log("[Bridge] 앱 -> 웹 메시지 전송:", message);
    }
  }, []);

  // ===== 네이티브 기능 핸들러들 =====

  // 보상형 전면광고 표시
  const handleShowRewardedAd = useCallback(
    async (payload: any) => {
      console.log("[Ad] 보상형 광고 요청:", payload);
      adPayloadRef.current = payload;

      if (adLoaded) {
        try {
          await rewardedInterstitial.show();
        } catch (e) {
          console.warn("[Ad] 광고 표시 실패:", e);
          // 광고 실패 시 보상 없이 콜백 (UX 저해 최소화)
          sendMessageToWeb({
            type: "AD_REWARD_FAILED",
            payload: {
              rewardType: payload?.rewardType || "food_detail_access",
            },
          });
        }
      } else {
        console.log("[Ad] 광고 미로드 — 즉시 보상 처리 (fallback)");
        sendMessageToWeb({
          type: "AD_REWARD_EARNED",
          payload: { rewardType: payload?.rewardType || "food_detail_access" },
        });
        // 백그라운드에서 다음 광고 로드 시도
        rewardedInterstitial.load();
      }
    },
    [adLoaded, sendMessageToWeb],
  );

  // 푸시 알림 등록
  const handleRegisterPush = useCallback(
    async (payload: any) => {
      console.log("[Push] 푸시 알림 등록 요청:", payload);
      sendMessageToWeb({
        type: "PUSH_REGISTERED",
        payload: { success: true, token: "simulated_token_12345" },
      });
    },
    [sendMessageToWeb],
  );

  // 햅틱 피드백
  const handleHapticFeedback = useCallback(async (type?: string) => {
    try {
      switch (type) {
        case "success":
          await Haptics.notificationAsync(
            Haptics.NotificationFeedbackType.Success,
          );
          break;
        case "warning":
          await Haptics.notificationAsync(
            Haptics.NotificationFeedbackType.Warning,
          );
          break;
        case "error":
          await Haptics.notificationAsync(
            Haptics.NotificationFeedbackType.Error,
          );
          break;
        case "heavy":
          await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
          break;
        case "medium":
          await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          break;
        default:
          await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
    } catch (error) {
      console.log("[Haptic] 햅틱 피드백 오류:", error);
    }
  }, []);

  // 디바이스 정보 전송
  const sendDeviceInfoToWeb = useCallback(() => {
    const deviceInfo = {
      platform: Platform.OS,
      version: Platform.Version,
      appVersion: Constants.expoConfig?.version || "1.0.0",
      isNativeApp: true,
    };
    sendMessageToWeb({
      type: "DEVICE_INFO",
      payload: deviceInfo,
    });
  }, [sendMessageToWeb]);

  // ===== 웹 -> 앱 브릿지 메시지 핸들러 =====
  const handleMessage = useCallback(
    (event: WebViewMessageEvent) => {
      try {
        const message: BridgeMessage = JSON.parse(event.nativeEvent.data);
        console.log("[Bridge] 웹에서 메시지 수신:", message);

        switch (message.type) {
          case "CONSOLE_LOG":
            console.log("[Web Console]", message.payload);
            break;
          case "SHOW_REWARDED_AD":
            handleShowRewardedAd(message.payload);
            break;
          case "REGISTER_PUSH":
            handleRegisterPush(message.payload);
            break;
          case "HAPTIC_FEEDBACK":
            handleHapticFeedback(message.payload?.type);
            break;
          case "GET_DEVICE_INFO":
            sendDeviceInfoToWeb();
            break;
          default:
            console.log("[Bridge] 알 수 없는 메시지 타입:", message.type);
        }
      } catch (error) {
        console.error("[Bridge] 메시지 파싱 오류:", error);
      }
    },
    [
      handleShowRewardedAd,
      handleRegisterPush,
      handleHapticFeedback,
      sendDeviceInfoToWeb,
    ],
  );

  // ===== 웹뷰에 주입할 JavaScript (브릿지 초기화 및 콘솔 래핑) =====
  const injectedJavaScript = `
    (function() {
      window.isNativeApp = true;
      window.nativePlatform = '${Platform.OS}';

      // 콘솔 로그를 네이티브로 전달
      const originalLog = console.log;
      console.log = function() {
        originalLog.apply(console, arguments);
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify({ 
            type: 'CONSOLE_LOG', 
            payload: Array.from(arguments).map(arg => String(arg)).join(' ')
          }));
        }
      };

      window.sendToNative = function(type, payload) {
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify({ type, payload }));
        }
      };

      document.documentElement.style.setProperty('--safe-area-top', '${insets.top}px');
      document.documentElement.style.setProperty('--safe-area-bottom', '${insets.bottom}px');
      
      console.log('[PigOut Ready] 브릿지 초기화 및 주소:', window.location.href);
    })();
    true;
  `;

  if (loadError) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorIcon}>🐷</Text>
        <Text style={styles.errorTitle}>연결 오류</Text>
        <Text style={styles.errorMessage}>{loadError}</Text>
        <Text style={styles.urlText}>Target: {WEB_URL}</Text>
        <Text
          style={styles.retryButton}
          onPress={() => {
            setLoadError(null);
            setIsLoading(true);
            webViewRef.current?.reload();
          }}
        >
          다시 시도
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingBottom: insets.bottom }]}>
      <WebView
        ref={webViewRef}
        source={{ uri: WEB_URL }}
        style={styles.webview}
        javaScriptEnabled={true}
        domStorageEnabled={true}
        startInLoadingState={true}
        allowsInlineMediaPlayback={true}
        mediaPlaybackRequiresUserAction={false}
        allowsBackForwardNavigationGestures={true}
        injectedJavaScript={injectedJavaScript}
        onMessage={handleMessage}
        onNavigationStateChange={(navState) => {
          setCanGoBack(navState.canGoBack);
          setCurrentUrl(navState.url);
          if (!navState.loading) {
            setIsLoading(false);
          }
        }}
        onLoadStart={() => {
          // 첫 로드(URL에 5173이 포함된 초기 로드)시에만 로딩 표시
          if (currentUrl === WEB_URL) {
            setIsLoading(true);
          }
        }}
        onLoadEnd={() => setIsLoading(false)}
        onError={(syntheticEvent) => {
          const { nativeEvent } = syntheticEvent;
          console.error("[WebView] 로딩 오류:", nativeEvent);
          setLoadError(
            nativeEvent.description || "페이지를 불러올 수 없습니다.",
          );
        }}
        cacheEnabled={false} // 개발 중에는 캐시 비활성화
      />

      {/* 상단 그라데이션 오버레이 */}
      <LinearGradient
        colors={["rgba(255,255,255,1)", "rgba(255,255,255,0)"]}
        style={[styles.topGradient, { height: insets.top + 10 }]}
      />

      {isLoading && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="large" color={COLORS.primaryRed} />
          <Text style={styles.loadingText}>서버 연결 중...</Text>
          <Text style={styles.urlSubText}>{currentUrl}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.white,
  },
  webview: {
    flex: 1,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: COLORS.white,
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: COLORS.gray,
  },
  errorContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 40,
    backgroundColor: COLORS.white,
  },
  errorIcon: {
    fontSize: 64,
    marginBottom: 20,
  },
  errorTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: COLORS.black,
    marginBottom: 12,
  },
  errorMessage: {
    fontSize: 14,
    color: COLORS.gray,
    textAlign: "center",
    marginBottom: 24,
  },
  retryButton: {
    fontSize: 16,
    fontWeight: "600",
    color: COLORS.primaryRed,
    paddingVertical: 12,
    paddingHorizontal: 32,
    borderWidth: 2,
    borderColor: COLORS.primaryRed,
    borderRadius: 24,
  },
  urlText: {
    fontSize: 12,
    color: COLORS.gray,
    marginTop: 8,
  },
  urlSubText: {
    fontSize: 10,
    color: COLORS.gray,
    marginTop: 4,
  },
  topGradient: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
  },
});
