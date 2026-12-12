package expo.modules.guruinsets

import android.view.View
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * 구루픽 화면 안전여백 측정 모듈.
 *
 * 왜 필요한가
 *  · 안드로이드 15+(엣지투엣지 강제) + New Architecture 조합에서 react-native-safe-area-context 가
 *    insets 를 0 으로 보고하는 기기가 있다(갤럭시 S23+ 실측). 그러면 헤더가 상태바 시계와 겹치고
 *    하단 CTA·탭바가 3버튼 내비게이션 바에 깔린다.
 *  · JS 에서 StatusBar.currentHeight 만으로는 하단(내비게이션 바) 높이를 알 수 없다.
 * 그래서 창의 rootWindowInsets 를 직접 읽어 dp 로 돌려준다. 읽기 전용이며 어떤 권한도 요구하지 않는다.
 *
 * 값은 '앱 내용 뷰' 기준이다. 엣지투엣지면 내용 뷰가 창 전체를 덮으므로 시스템 바 높이만큼,
 * 창이 이미 시스템 바만큼 들어가 있으면 0 이 된다 — 어느 쪽에서도 과하게 밀지 않는다.
 * UI 스레드에서 읽고, 창이 아직 준비되지 않았으면 빈 맵을 돌려준다(JS 가 재시도).
 */
class GuruInsetsModule : Module() {

  override fun definition() = ModuleDefinition {
    Name("GuruInsets")

    AsyncFunction("windowInsets") { promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.resolve(emptyMap<String, Any?>())
        return@AsyncFunction
      }
      activity.runOnUiThread {
        val out: Map<String, Any?> = try {
          val decor = activity.window?.decorView
          val content = activity.findViewById<View>(android.R.id.content) ?: decor
          val root = decor?.let { ViewCompat.getRootWindowInsets(it) }
          if (root == null || content == null) {
            emptyMap()
          } else {
            val density = activity.resources.displayMetrics.density.takeIf { it > 0f } ?: 1f
            val bars = root.getInsets(
              WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
            )
            val ime = root.getInsets(WindowInsetsCompat.Type.ime())

            // 창 안에서 내용 뷰가 차지하지 않는 가장자리(px) — 이만큼은 이미 안전하다.
            val contentLoc = IntArray(2)
            val decorLoc = IntArray(2)
            content.getLocationOnScreen(contentLoc)
            decor.getLocationOnScreen(decorLoc)
            val offsetX = (contentLoc[0] - decorLoc[0]).coerceAtLeast(0)
            val offsetY = (contentLoc[1] - decorLoc[1]).coerceAtLeast(0)
            val gapRight = (decor.width - offsetX - content.width).coerceAtLeast(0)
            val gapBottom = (decor.height - offsetY - content.height).coerceAtLeast(0)

            fun dp(px: Int) = (px.coerceAtLeast(0) / density).toDouble()
            mapOf(
              "top" to dp(bars.top - offsetY),
              "bottom" to dp(bars.bottom - gapBottom),
              "left" to dp(bars.left - offsetX),
              "right" to dp(bars.right - gapRight),
              "imeBottom" to dp(ime.bottom - gapBottom),
              "edgeToEdge" to (offsetY == 0 && gapBottom == 0)
            )
          }
        } catch (_: Exception) {
          emptyMap()
        }
        promise.resolve(out)
      }
    }
  }
}
