import java.util.Properties

plugins {
    id("com.android.application")
}

// Clé de signature propre à Escale (à garder : les mises à jour doivent être signées avec la même).
val cle = Properties().apply {
    val f = rootProject.file("signature/signature.properties")
    if (f.exists()) f.inputStream().use { load(it) }
}

// Clé Geoapify (restaurants autour des repas), à coller dans cles/geoapify.txt ; sans elle, l'appli passe par Overpass.
val cleGeoapify = rootProject.file("cles/geoapify.txt").let { if (it.exists()) it.readText().trim().replace("\"", "") else "" }

// Contact mis dans le User-Agent (demandé par Transitous) : relu dans js/transport.js (config.contact), pour n'avoir
// qu'une ligne à changer. Seuls les caractères permis dans un en-tête HTTP sont gardés.
val contactTransitous = Regex("""contact:\s*'([^']*)'""")
    .find(file("src/main/assets/www/js/transport.js").readText())?.groupValues?.get(1).orEmpty()
    .filter { it in ' '..'~' && it != '"' && it != '\\' && it != '(' && it != ')' }.trim()

android {
    namespace = "fr.escale.voyage"
    compileSdk = 37

    defaultConfig {
        applicationId = "fr.escale.voyage"
        minSdk = 26
        targetSdk = 36
        versionCode = 3
        versionName = "1.2"
        buildConfigField("String", "GEOAPIFY", "\"" + cleGeoapify + "\"")
        buildConfigField("String", "CONTACT", "\"" + contactTransitous + "\"")
    }

    signingConfigs {
        create("escale") {
            storeFile = rootProject.file("signature/escale.jks")
            storePassword = cle.getProperty("motdepasse")
            keyAlias = "escale"
            keyPassword = cle.getProperty("motdepasse")
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("escale")
        }
    }

    buildFeatures {
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation("androidx.webkit:webkit:1.12.1")
}
