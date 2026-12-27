# ProGuard/R8 regras para Raiz Digital (Capacitor + WebView + Dexie/IndexedDB)
# Mantém classes refletidas e bridges JavaScript do Capacitor funcionando após minificação.

# Capacitor BridgeActivity / WebView
-keep class com.getcapacitor.** { *; }
-keep public class com.getcapacitor.bridge.** { *; }
-keepnames class com.getcapacitor.** { *; }
-keepclassmembers class com.getcapacitor.** {
    @com.getcapacitor.PluginMethod *;
}

# WebView JavaScript interface
-keepclassmembers class * extends android.webkit.WebViewClient {
    public *;
}
-keepclassmembers class * extends android.webkit.WebChromeClient {
    public *;
}
-keepclassmembers class * implements android.webkit.ValueCallback {
    public *;
}
-keepclassmembers class * extends android.webkit.WebView {
    public *;
}

# Dexie / IndexedDB (IndexedDB é nativo do WebView Android, sem classes Java)
# Mantém apenas se houver wrappers nativos próprios.

# AndroidX / core
-keep class androidx.core.** { *; }
-keep interface androidx.core.** { *; }

# Preservar nomes de classes para refletido / JNI do Capacitor
-keepnames class * extends android.app.Activity
-keepnames class * extends android.app.Application
-keepnames class * extends android.content.Context

# Não remover atributos necessários para stack traces úteis em release
-keepattributes SourceFile,LineNumberTable

# Avisos não bloqueantes
-dontnote com.getcapacitor.**
-dontwarn androidx.**
-dontwarn com.getcapacitor.**
