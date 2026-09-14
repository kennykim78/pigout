package kr.co.wemeet.medieat;

import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    /**
     * targetSdk 35+ 부터 안드로이드가 에지-투-에지를 강제한다. Capacitor 의 컨텐츠 뷰
     * (capacitor_bridge_layout_main.xml 의 CoordinatorLayout) 에는 fitsSystemWindows 가
     * 없고 Capacitor 8 은 인셋 처리를 전혀 하지 않으므로, 웹뷰가 내비게이션 바 뒤까지
     * 그려진다. 그래서 AdMob 배너 아래로 페이지 하단(예: "결과 신고" 푸터)이 비쳐
     * 배너가 바닥에 붙지 않고 붕 뜬 것처럼 보였다.
     *
     * 여기서는 **하단 인셋만** 컨텐츠 뷰 패딩으로 흡수한다:
     *  - 웹뷰 하단 = 내비게이션 바 상단  → 배너 아래에 페이지 내용이 비치지 않는다
     *  - 배너(mAdViewLayout)도 같은 컨텐츠 뷰의 자식이라 패딩 안쪽 바닥에 붙는다
     *
     * 자식에게 내려보내는 인셋에서 systemBars 의 **bottom 성분만** 0 으로 만든다.
     * 패치된 BannerExecutor 는 "자기에게 도달한 인셋"만큼만 하단 마진을 주므로,
     * 여기서 이미 흡수한 내비게이션 바 높이가 배너에서 한 번 더 더해지는 이중 보정이
     * 생기지 않는다.
     *
     * top/left/right 는 일부러 건드리지 않는다. 상태바 쪽 동작과 모든 화면의 헤더
     * 레이아웃을 지금 그대로 유지해 변경 범위를 화면 하단으로만 제한하기 위해서다.
     * IME 인셋도 그대로 통과시킨다(키보드 처리 무변경).
     *
     * Android 14 이하에서는 시스템이 이미 컨텐츠 뷰를 인셋해서 여기 도달하는 하단
     * 시스템 바 인셋이 0 이므로 패딩도 0 — 동작 변화가 없다.
     */
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        applyBottomSystemBarInset();
    }

    private void applyBottomSystemBarInset() {
        final ViewGroup contentRoot = findViewById(android.R.id.content);
        if (contentRoot == null || contentRoot.getChildCount() == 0) {
            return;
        }
        final View content = contentRoot.getChildAt(0);

        // 내비게이션 바 밴드에 windowBackground 대신 앱 surface 색을 깐다.
        content.setBackgroundColor(ContextCompat.getColor(this, R.color.system_bar_surface));

        ViewCompat.setOnApplyWindowInsetsListener(content, (view, windowInsets) -> {
            final Insets bars = windowInsets.getInsets(WindowInsetsCompat.Type.systemBars());

            // 하단만 흡수. 기존 좌/상/우 패딩은 보존한다.
            view.setPadding(view.getPaddingLeft(), view.getPaddingTop(), view.getPaddingRight(), bars.bottom);

            // 자식에게는 bottom 성분만 0 으로 바꿔 전달 (top/left/right 는 그대로).
            return new WindowInsetsCompat.Builder(windowInsets)
                .setInsets(WindowInsetsCompat.Type.systemBars(), Insets.of(bars.left, bars.top, bars.right, 0))
                .build();
        });
        ViewCompat.requestApplyInsets(content);
    }
}
