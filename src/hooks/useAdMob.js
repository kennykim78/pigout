import { useEffect } from "react";
import { Capacitor } from "@capacitor/core";
import {
  AdMob,
  BannerAdSize,
  BannerAdPosition,
  RewardInterstitialAdPluginEvents,
} from "@capacitor-community/admob";
import { ADMOB } from "../config/admob";
import { useAdStore } from "../store/adStore";
import { reportAdImpression } from "../services/api";

// 모듈 레벨 상태(리렌더 무관)
let initialized = false;
let initializing = false;
let bannerActive = false;
let interstitialActive = false;
let rewardedActive = false;

// 사전 로드(pre-load) 상태: 로드 완료 광고를 들고 있다가 즉시 show해 누수구간 축소.
let rewardedReady = false;
let rewardedLoading = false;
let interstitialReady = false;
let interstitialLoading = false;

const isNativeAndroid = () =>
  Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";

// 보상형 전면을 미리 로드. prepare는 로드 완료 시 resolve → ready 플래그 세움.
async function preloadRewarded() {
  if (!isNativeAndroid() || !initialized || rewardedReady || rewardedLoading)
    return;
  rewardedLoading = true;
  try {
    await AdMob.prepareRewardInterstitialAd({
      adId: ADMOB.rewardedInterstitial,
      isTesting: ADMOB.isTesting,
    });
    rewardedReady = true;
  } catch (e) {
    rewardedReady = false;
    console.error("preload rewarded failed:", e);
  } finally {
    rewardedLoading = false;
  }
}

// 일반 전면을 미리 로드. 동일 패턴.
async function preloadInterstitial() {
  if (!isNativeAndroid() || !initialized || interstitialReady || interstitialLoading)
    return;
  interstitialLoading = true;
  try {
    await AdMob.prepareInterstitial({
      adId: ADMOB.interstitial,
      isTesting: ADMOB.isTesting,
    });
    interstitialReady = true;
  } catch (e) {
    interstitialReady = false;
    console.error("preload interstitial failed:", e);
  } finally {
    interstitialLoading = false;
  }
}

async function ensureInit() {
  if (!isNativeAndroid() || initialized || initializing) return;
  initializing = true;
  try {
    await AdMob.initialize({
      requestConfiguration: {
        keywords: ["health", "medicine", "nutrition", "supplement"],
        contentUrl: "https://checkyak.wemeet.co.kr",
      },
    });
    initialized = true;
    // 초기 사전 로드: init 비차단(fire-and-forget). 첫 게이트/전면을 즉시 show.
    preloadRewarded();
    preloadInterstitial();
  } catch (e) {
    console.error("AdMob init failed:", e);
  } finally {
    initializing = false;
  }
}

export const useAdMob = () => {
  useEffect(() => {
    ensureInit();
  }, []);

  const showBanner = async () => {
    if (!isNativeAndroid() || !initialized || bannerActive || interstitialActive)
      return;
    bannerActive = true;
    try {
      await AdMob.showBanner({
        adId: ADMOB.banner,
        isTesting: ADMOB.isTesting,
        adSize: BannerAdSize.BANNER,
        position: BannerAdPosition.BOTTOM_CENTER,
        margin: 0,
      });
      reportAdImpression("banner");
    } catch (e) {
      bannerActive = false;
      console.error("showBanner failed:", e);
    }
  };

  const removeBanner = async () => {
    if (!isNativeAndroid() || !bannerActive) return;
    try {
      await AdMob.removeBanner();
    } catch (e) {
      console.error("removeBanner failed:", e);
    } finally {
      bannerActive = false;
    }
  };

  // 분석 타입별 빈도 규칙에 맞으면 전면 노출. 분석 흐름과 독립(비차단).
  const maybeShowInterstitial = async (type) => {
    if (!isNativeAndroid() || interstitialActive) return;
    if (!useAdStore.getState().shouldShowInterstitial(type)) return;
    interstitialActive = true;
    try {
      if (bannerActive) await removeBanner(); // 충돌 방지
      // 미리 로드돼 있으면 prepare 스킵하고 즉시 show(누수구간 축소). 폴백: 지금 로드.
      if (!interstitialReady) await preloadInterstitial();
      if (interstitialReady) {
        interstitialReady = false; // 소비
        await AdMob.showInterstitial();
        reportAdImpression("interstitial");
      }
    } catch (e) {
      console.error("interstitial failed:", e);
    } finally {
      interstitialActive = false;
      preloadInterstitial(); // 재장전: 다음 호출이 즉시 show되도록(fire-and-forget)
    }
  };

  // 일반 전면 1회를 강제 노출(빈도 카운터 무시). 보상형 거절/중단 시 fallback으로 사용.
  // 비차단·예외 안전. 웹/미초기화면 no-op.
  const showInterstitialOnce = async () => {
    if (!isNativeAndroid() || !initialized || interstitialActive) return;
    interstitialActive = true;
    try {
      if (bannerActive) await removeBanner(); // 충돌 방지
      // 미리 로드돼 있으면 prepare 스킵하고 즉시 show(누수구간 축소). 폴백: 지금 로드.
      if (!interstitialReady) await preloadInterstitial();
      if (interstitialReady) {
        interstitialReady = false; // 소비
        await AdMob.showInterstitial();
        reportAdImpression("interstitial");
      }
    } catch (e) {
      console.error("interstitial(once) failed:", e);
    } finally {
      interstitialActive = false;
      preloadInterstitial(); // 재장전(fire-and-forget)
    }
  };

  /**
   * 보상형 전면(Rewarded Interstitial) 게이트. prepare→show 후 리스너로 판정.
   * - Rewarded 수신 → rewarded 플래그
   * - Dismissed → 흐름 종료(rewarded면 해금, 아니면 거절)
   * - FailedToShow → {rewarded:false, shown:false}
   * 종료 시 모든 리스너 제거. 네이티브 아님/미초기화/실패면 {rewarded:false, shown:false}.
   * show 성공 시 reportAdImpression("rewarded_interstitial").
   * @param {"deep"|"otc"} _type 호출 맥락(현재 동작 동일, 보고/추적용).
   * @returns {Promise<{ rewarded:boolean, shown:boolean }>}
   */
  const showRewardedGate = async (_type) => {
    if (!isNativeAndroid() || !initialized || rewardedActive) {
      return { rewarded: false, shown: false };
    }
    rewardedActive = true;

    const handles = [];
    const cleanup = async () => {
      for (const h of handles) {
        try {
          await h.remove();
        } catch {
          /* ignore */
        }
      }
      handles.length = 0;
    };

    let rewarded = false;
    let settled = false;
    let resolveGate;
    let timer;
    const gate = new Promise((res) => {
      resolveGate = res;
    });
    const finish = (shown) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolveGate({ rewarded, shown });
    };

    try {
      if (bannerActive) await removeBanner(); // single-banner plugin → 충돌 방지

      // 리스너를 await로 동기 수집(레이스·누수 제거) — show 이전에 모두 등록.
      handles.push(
        await AdMob.addListener(RewardInterstitialAdPluginEvents.Rewarded, () => {
          rewarded = true;
        }),
      );
      handles.push(
        await AdMob.addListener(RewardInterstitialAdPluginEvents.Dismissed, () => {
          finish(true);
        }),
      );
      handles.push(
        await AdMob.addListener(RewardInterstitialAdPluginEvents.FailedToShow, () => {
          finish(false);
        }),
      );
      // 광고가 실제로 표시되기 시작하면 로드-가드 타임아웃을 해제한다. 이후로는
      // 시청 길이와 무관하게 Dismissed/Rewarded만으로 종결 — 30s보다 긴 광고를
      // 시청 중인데 타임아웃이 먼저 finish(false)로 끊어 보상형+일반전면이 이중
      // 노출되는 것을 방지(보상 시청 후 또 전면 뜨는 케이스 차단).
      handles.push(
        await AdMob.addListener(RewardInterstitialAdPluginEvents.Showed, () => {
          if (timer) {
            clearTimeout(timer);
            timer = null;
          }
        }),
      );

      // 방어적 타임아웃: 광고 '로드' 단계가 어떤 이벤트도/거부도 없이 멈추는 비정상
      // 상황에서만 의료 결과가 영구 hang되지 않도록 30s 후 거절로 종결. 광고가
      // 표시되기 시작(Showed)하면 위에서 즉시 해제되므로 시청 단계는 선점하지 않음.
      timer = setTimeout(() => finish(false), 30000);

      try {
        // 미리 로드돼 있으면 prepare 스킵하고 즉시 show(누수구간 축소).
        // 폴백: 미리 안 됐으면 지금 로드(위 30s 타임아웃이 이 구간을 보호).
        if (!rewardedReady) await preloadRewarded();
        if (rewardedReady) {
          rewardedReady = false; // 소비
          await AdMob.showRewardInterstitialAd();
          reportAdImpression("rewarded_interstitial");
        } else {
          finish(false); // 로드 실패 → 즉시 거절 종결(영구 hang 없음)
        }
      } catch (e) {
        console.error("rewarded gate failed:", e);
        finish(false);
      }

      return await gate;
    } catch (e) {
      console.error("rewarded gate error:", e);
      return { rewarded: false, shown: false };
    } finally {
      if (timer) clearTimeout(timer);
      await cleanup();
      rewardedActive = false;
      preloadRewarded(); // 재장전: 다음 게이트가 즉시 show되도록(fire-and-forget)
    }
  };

  return {
    showBanner,
    removeBanner,
    maybeShowInterstitial,
    showInterstitialOnce,
    showRewardedGate,
    isNativeAndroid: isNativeAndroid(),
  };
};
