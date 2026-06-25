import { useEffect } from "react";
import { Capacitor } from "@capacitor/core";
import { AdMob } from "@capacitor-community/admob";
import { reportAdImpression } from "../services/api";

// 모듈 레벨 상태: 컴포넌트 리렌더링과 무관하게 광고 상태 유지
let isAdMobInitialized = false;
let isAdMobInitializing = false;
let isBannerActive = false;
let isInterstitialActive = false;

/**
 * Hook for managing AdMob ads in Capacitor app
 * Handles initialization, loading, and displaying rewarded interstitial ads
 */
export const useAdMob = () => {
  const isNative = Capacitor.isNativePlatform();
  const isAndroid = Capacitor.getPlatform() === "android";

  // Ad unit IDs from AdMob console
  const ADMOB_APP_ID = "ca-app-pub-1584652684739090~3106856740";
  const REWARDED_INTERSTITIAL_ID = "ca-app-pub-1584652684739090/4014958744";
  const TEST_REWARDED_INTERSTITIAL_ID = "ca-app-pub-3940256099942544/5354046379"; // Official Reward Interstitial Test ID
  const BANNER_ID = "ca-app-pub-1584652684739090/5716456568"; // 실제 배너 광고 단위 ID

  // Initialize AdMob when app loads (only on native)
  useEffect(() => {
    if (isNative && isAndroid && !isAdMobInitialized && !isAdMobInitializing) {
      initializeAdMob();
    }
  }, [isNative, isAndroid]);

  const initializeAdMob = async () => {
    if (isAdMobInitialized || isAdMobInitializing) return;
    isAdMobInitializing = true;
    try {
      await AdMob.initialize({
        requestConfiguration: {
          keywords: ["health", "medicine", "nutrition"],
          contentUrl: "https://pigout.vercel.app",
        },
      });
      isAdMobInitialized = true;
      console.log("AdMob initialized successfully");
    } catch (error) {
      console.error("AdMob initialization failed:", error);
    } finally {
      isAdMobInitializing = false;
    }
  };

  /**
   * Show rewarded interstitial ad
   * Returns: true if ad was shown, false if failed or not on native
   */
  const showRewardedInterstitialAd = async () => {
    if (!isNative || !isAndroid) {
      console.log("AdMob not available on web platform");
      return false;
    }

    // 이미 전면 광고가 실행 중이면 스킵
    if (isInterstitialActive) {
      console.log("Interstitial ad already active, skipping");
      return false;
    }

    // 배너가 활성화되어 있으면 먼저 제거 (충돌 방지)
    if (isBannerActive) {
      try {
        await AdMob.removeBanner();
        isBannerActive = false;
      } catch (e) {
        console.warn("배너 제거 중 오류:", e);
      }
    }

    isInterstitialActive = true;
    try {
      // Prepare the ad
      await AdMob.prepareRewardInterstitialAd({
        adId: REWARDED_INTERSTITIAL_ID,
        isTesting: false,
      });

      // Show the ad
      const result = await AdMob.showRewardInterstitialAd();
      console.log("Rewarded interstitial ad shown successfully:", result);
      // 실제 노출 성공 시 1회 보고 (fire-and-forget, 가드는 위 isNative/isAndroid에서 처리됨)
      reportAdImpression("rewarded_interstitial");
      return true;
    } catch (error) {
      console.error("Failed to show rewarded interstitial ad:", error);
      // Fall back to test ad
      return showTestRewardedInterstitialAd();
    } finally {
      isInterstitialActive = false;
    }
  };

  /**
   * Show test rewarded interstitial ad (for development/testing)
   */
  const showTestRewardedInterstitialAd = async () => {
    if (!isNative || !isAndroid) {
      console.log("AdMob not available on web platform");
      return false;
    }

    isInterstitialActive = true;
    try {
      await AdMob.prepareRewardInterstitialAd({
        adId: TEST_REWARDED_INTERSTITIAL_ID, // Using test ID
        isTesting: true,
      });

      const result = await AdMob.showRewardInterstitialAd();
      console.log("Test rewarded interstitial ad shown:", result);
      return true;
    } catch (error) {
      console.error("Failed to show test ad:", error);
    } finally {
      isInterstitialActive = false;
    }
    return false;
  };

  /**
   * Show banner ad at the bottom of the screen
   */
  const showBannerAd = async () => {
    if (!isNative || !isAndroid) {
      return;
    }

    // 이미 배너가 활성화 중이거나 전면 광고 중이면 스킵
    if (isBannerActive || isInterstitialActive) {
      console.log("Banner/Interstitial already active, skipping banner");
      return;
    }

    // AdMob 초기화 대기
    if (!isAdMobInitialized) {
      console.log("AdMob not yet initialized, skipping banner");
      return;
    }

    isBannerActive = true;
    try {
      await AdMob.showBanner({
        adId: BANNER_ID, // 실제 배너 광고 단위 ID
        isTesting: false,
        adSize: "BANNER",
        position: "BOTTOM_CENTER",
        margin: 0,
      });
      console.log("Banner ad shown");
      // 배너 실제 노출 성공 직후 1회만 보고 (단일 choke-point — 컴포넌트 호출부 5곳이 아닌 여기서)
      // 위 isNative/isAndroid/초기화 가드를 통과한 경우에만 도달하므로 웹에서는 호출되지 않음.
      reportAdImpression("banner");
    } catch (error) {
      isBannerActive = false;
      console.error("Failed to show banner ad:", error);
    }
  };

  /**
   * Hide banner ad
   */
  const hideBannerAd = async () => {
    if (!isNative || !isAndroid) {
      return;
    }

    try {
      await AdMob.hideBanner();
      console.log("Banner ad hidden");
    } catch (error) {
      console.error("Failed to hide banner ad:", error);
    }
  };

  /**
   * Resume banner ad
   */
  const resumeBannerAd = async () => {
    if (!isNative || !isAndroid) {
      return;
    }

    try {
      await AdMob.resumeBanner();
      console.log("Banner ad resumed");
    } catch (error) {
      console.error("Failed to resume banner ad:", error);
    }
  };

  /**
   * Remove banner ad completely
   */
  const removeBannerAd = async () => {
    if (!isNative || !isAndroid) {
      return;
    }

    if (!isBannerActive) {
      return; // 활성 배너 없으면 스킵
    }

    try {
      await AdMob.removeBanner();
      isBannerActive = false;
      console.log("Banner ad removed");
    } catch (error) {
      console.error("Failed to remove banner ad:", error);
    }
  };

  return {
    isNative,
    isAndroid,
    showRewardedInterstitialAd,
    showTestRewardedInterstitialAd,
    showBannerAd,
    hideBannerAd,
    resumeBannerAd,
    removeBannerAd,
  };
};
