# R8 rules for the release build (22 Dec 2026).
#
# Google Play asks for at least 25 % of the DEX code shrunk, optimized and
# obfuscated from February 2027 on. Minification had been off since July 2026
# (2a4059e): Google sign-in silently did nothing once R8 had run. The exact cause
# was never traced; these rules keep everything that is called by name.
#
# What is called by name, and so must keep its name here:
#  - the plugins: the page calls each @Command by its method name, and Rust
#    creates each plugin class by its name;
#  - the arguments and answers of the commands: Jackson fills and reads them by
#    field, getter and annotation;
#  - the activity and the WebView: Rust calls them through JNI (wry's own rules
#    leave out getCookies and clearAllBrowsingData).
# It is a few hundred small classes. The big libraries (androidx, Play services,
# Billing, Media3, Tink, Guava, Kotlin) bring their own rules and are shrunk.

# Tauri itself, its plugins, ours, and the app.
-keep class app.tauri.** { *; }
-keep class com.readest.** { *; }
-keep class com.bilingify.readest.** { *; }
-keep class com.plugin.fs.** { *; }
-keep class com.tauri.plugin.** { *; }
-keep class ch.manaf.tauri_plugins.** { *; }
# A plugin added later from another package.
-keep @app.tauri.annotation.TauriPlugin class * { *; }
-keep @app.tauri.annotation.InvokeArg class * { *; }

# Jackson finds its (de)serializers, constructors and annotations by reflection.
-keep class com.fasterxml.jackson.** { *; }

# Annotations and generic types read at run time; line numbers so that a crash
# report can be read back with the mapping file.
-keepattributes *Annotation*,AnnotationDefault,Signature,InnerClasses,EnclosingMethod,Exceptions
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile

# Types that the libraries mention and that no Android app contains: compile-time
# annotations, desktop Java, and Google's HTTP client, an option of Tink that the
# app does not use. The list is the exact difference between the types named in
# the 1.1.7 bundle and those it defines.
-dontwarn com.google.api.client.http.**
-dontwarn com.google.errorprone.annotations.**
-dontwarn java.beans.**
-dontwarn java.lang.instrument.**
-dontwarn java.lang.reflect.AnnotatedType
-dontwarn javax.annotation.**
-dontwarn javax.lang.model.element.Modifier
-dontwarn kotlin.annotations.jvm.**
-dontwarn libcore.io.Memory
-dontwarn org.checkerframework.**
-dontwarn org.joda.time.**
-dontwarn org.jspecify.**
-dontwarn sun.misc.**
