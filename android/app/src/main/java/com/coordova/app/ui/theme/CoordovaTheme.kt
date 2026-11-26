package com.coordova.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

val CoordovaNavy = Color(0xFF102B46)
val CoordovaTeal = Color(0xFF20B89A)
val CoordovaTealDark = Color(0xFF18987F)
val CoordovaBackground = Color(0xFFF4F6F9)
val CoordovaSurface = Color(0xFFFFFFFF)
val CoordovaCharcoal = Color(0xFF2B3440)
val CoordovaMuted = Color(0xFF64748B)
val CoordovaError = Color(0xFFBE123C)

private val CoordovaColorScheme = lightColorScheme(
    primary = CoordovaNavy,
    onPrimary = Color.White,
    secondary = CoordovaTeal,
    onSecondary = Color.White,
    background = CoordovaBackground,
    onBackground = CoordovaNavy,
    surface = CoordovaSurface,
    onSurface = CoordovaNavy,
    surfaceVariant = Color(0xFFF8FAFC),
    onSurfaceVariant = CoordovaCharcoal,
    error = CoordovaError,
    onError = Color.White
)

private val CoordovaTypography = Typography(
    headlineMedium = TextStyle(
        fontSize = 24.sp,
        fontWeight = FontWeight.Bold,
        color = CoordovaNavy
    ),
    titleLarge = TextStyle(
        fontSize = 18.sp,
        fontWeight = FontWeight.Bold,
        color = CoordovaNavy
    ),
    titleMedium = TextStyle(
        fontSize = 15.sp,
        fontWeight = FontWeight.SemiBold,
        color = CoordovaNavy
    ),
    bodyMedium = TextStyle(
        fontSize = 14.sp,
        fontWeight = FontWeight.Normal,
        color = CoordovaCharcoal
    ),
    labelMedium = TextStyle(
        fontSize = 12.sp,
        fontWeight = FontWeight.SemiBold,
        color = CoordovaNavy
    )
)

@Composable
fun CoordovaTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = CoordovaColorScheme,
        typography = CoordovaTypography,
        content = content
    )
}
