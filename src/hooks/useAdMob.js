import { useEffect } from "react";
import { Capacitor } from "@capacitor/core";
import { AdMob } from "@capacitor-community/admob";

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
  const BANNER_ID = "ca-app-pub-3940256099942544/6300978111"; // Test ID

  // Initialize AdMob when app loads (only on native)
  useEffect(() => {
    if (isNative && isAndroid) {
      initializeAdMob();
    }
  }, [isNative, isAndroid]);

  const initializeAdMob = async () => {
    try {
      await AdMob.initialize({
        requestConfiguration: {
          keywords: ["health", "medicine", "nutrition"],
          contentUrl: "https://pigout.vercel.app",
        },
      });
      console.log("AdMob initialized successfully");
    } catch (error) {
      console.error("AdMob initialization failed:", error);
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

    try {
      // Prepare the ad
      const { rewarded } = await AdMob.prepareRewardedInterstitialAd({
        adId: REWARDED_INTERSTITIAL_ID,
      });

      if (rewarded) {
        // Show the ad
        const adShown = await AdMob.showRewardedInterstitialAd();

        if (adShown) {
          console.log("Rewarded interstitial ad shown successfully");
          return true;
        }
      }
    } catch (error) {
      console.error("Failed to show rewarded interstitial ad:", error);
      // Fall back to test ad
      return showTestRewardedInterstitialAd();
    }
    return false;
  };

  /**
   * Show test rewarded interstitial ad (for development/testing)
   */
  const showTestRewardedInterstitialAd = async () => {
    if (!isNative || !isAndroid) {
      console.log("AdMob not available on web platform");
      return false;
    }

    try {
      const { rewarded } = await AdMob.prepareRewardedInterstitialAd({
        adId: TEST_REWARDED_INTERSTITIAL_ID, // Using test ID
      });

      if (rewarded) {
        const adShown = await AdMob.showRewardedInterstitialAd();
        if (adShown) {
          console.log("Test rewarded interstitial ad shown");
          return true;
        }
      }
    } catch (error) {
      console.error("Failed to show test ad:", error);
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

    try {
      const { success } = await AdMob.showBanner({
        adUnitId: BANNER_ID, // Using test ID
        adSize: "BANNER",
        position: "BOTTOM",
        margin: 0,
      });

      if (success) {
        console.log("Banner ad shown");
      }
    } catch (error) {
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

    try {
      await AdMob.removeBanner();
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
