# COORDOVA release R8 / ProGuard rules
-keepattributes Signature,*Annotation*,InnerClasses,EnclosingMethod

# ViewModels instantiated reflectively by lifecycle-viewmodel-compose
-keepclassmembers class * extends androidx.lifecycle.ViewModel {
    <init>(...);
}
-keepclassmembers class * extends androidx.lifecycle.AndroidViewModel {
    <init>(android.app.Application);
}

# FileProvider authority for PDF/CSV sharing intents
-keep class androidx.core.content.FileProvider { *; }

# org.json persistence structures
-keep class org.json.** { *; }

# Keep COORDOVA domain enums/models for stable name/valueOf lookups and diagnostics
-keepclassmembers enum com.coordova.app.domain.surveying.** {
    public static **[] values();
    public static ** valueOf(java.lang.String);
}
-keep class com.coordova.app.domain.surveying.** { *; }
-keep class com.coordova.app.data.local.** { *; }

