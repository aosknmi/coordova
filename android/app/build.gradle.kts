plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "com.coordova.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.coordova.app"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    signingConfigs {
        val keystorePropsFile = rootProject.file("keystore.properties")
        val keystorePath = System.getenv("COORDOVA_KEYSTORE_PATH")
            ?: if (keystorePropsFile.exists()) {
                val props = java.util.Properties()
                keystorePropsFile.inputStream().use { props.load(it) }
                props.getProperty("storeFile")
            } else null

        if (!keystorePath.isNullOrBlank()) {
            val props = java.util.Properties()
            if (keystorePropsFile.exists()) {
                keystorePropsFile.inputStream().use { props.load(it) }
            }
            val storePasswordValue = System.getenv("COORDOVA_KEYSTORE_PASSWORD")
                ?: props.getProperty("storePassword")
            val keyAliasValue = System.getenv("COORDOVA_KEY_ALIAS")
                ?: props.getProperty("keyAlias")
            val keyPasswordValue = System.getenv("COORDOVA_KEY_PASSWORD")
                ?: props.getProperty("keyPassword")

            if (!storePasswordValue.isNullOrBlank() &&
                !keyAliasValue.isNullOrBlank() &&
                !keyPasswordValue.isNullOrBlank()
            ) {
                create("release") {
                    storeFile = rootProject.file(keystorePath)
                    storePassword = storePasswordValue
                    keyAlias = keyAliasValue
                    keyPassword = keyPasswordValue
                }
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            signingConfigs.findByName("release")?.let { signingConfig = it }
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        compose = true
    }
}

dependencies {
    implementation(platform("androidx.compose:compose-bom:2024.10.01"))
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.8.7")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-graphics")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")
    implementation("androidx.navigation:navigation-compose:2.8.4")

    testImplementation("junit:junit:4.13.2")
    androidTestImplementation("androidx.test.ext:junit:1.2.1")
    androidTestImplementation("androidx.test.espresso:espresso-core:3.6.1")
}
