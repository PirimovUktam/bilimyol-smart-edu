import java.util.Base64

plugins {
    id("com.android.application")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

// Firebase's native receiver can start before Flutter on a push delivery.
// Generate its default-app resources from the same public app configuration.
val dartDefines = (findProperty("dart-defines") as String?).orEmpty()
    .split(',')
    .filter { it.isNotEmpty() }
    .map { String(Base64.getDecoder().decode(it), Charsets.UTF_8).split('=', limit = 2) }
    .filter { it.size == 2 }
    .associate { it[0] to it[1] }
val firebaseResources = mapOf(
    "google_app_id" to dartDefines["FIREBASE_ANDROID_APP_ID"],
    "google_api_key" to dartDefines["FIREBASE_ANDROID_API_KEY"],
    "gcm_defaultSenderId" to dartDefines["FIREBASE_MESSAGING_SENDER_ID"],
    "project_id" to dartDefines["FIREBASE_PROJECT_ID"],
)

android {
    namespace = "uz.bilimyol.bilimyol_mobile"
    compileSdk = flutter.compileSdkVersion
    ndkVersion = flutter.ndkVersion
    buildFeatures {
        resValues = true
    }

    compileOptions {
        isCoreLibraryDesugaringEnabled = true
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    defaultConfig {
        // TODO: Specify your own unique Application ID (https://developer.android.com/studio/build/application-id.html).
        applicationId = "uz.bilimyol.bilimyol_mobile"
        // You can update the following values to match your application needs.
        // For more information, see: https://flutter.dev/to/review-gradle-config.
        minSdk = flutter.minSdkVersion
        targetSdk = flutter.targetSdkVersion
        versionCode = flutter.versionCode
        versionName = flutter.versionName
        if (firebaseResources.values.all { !it.isNullOrBlank() }) {
            firebaseResources.forEach { (key, value) -> resValue("string", key, value!!) }
        }
    }

    packaging {
        jniLibs {
            // Compress native .so libraries in release APKs so split-per-ABI
            // download size stays well below 80 MB without dropping used media.
            useLegacyPackaging = true
        }
    }

    buildTypes {
        release {
            // TODO: Add your own signing config for the release build.
            // Signing with the debug keys for now, so `flutter run --release` works.
            signingConfig = signingConfigs.getByName("debug")
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17
    }
}

dependencies {
    coreLibraryDesugaring("com.android.tools:desugar_jdk_libs:2.1.5")
}

flutter {
    source = "../.."
}
