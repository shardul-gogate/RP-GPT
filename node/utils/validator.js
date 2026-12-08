const MaxGameNameLength = 100;

// shortcut: Windows reserved names (CON, NUL) are not rejected; the app targets macOS/Linux. Add if Windows is supported.
export const validGameName = (gameName) => {
    if (!gameName || typeof gameName !== "string" || gameName.length > MaxGameNameLength || /[\x00-\x1f\x7f]/.test(gameName)
        || gameName.trim() === "" || gameName === "." || gameName.includes("..") || gameName.includes("/") || gameName.includes("\\")) {
        return false
    }
    return true
}
