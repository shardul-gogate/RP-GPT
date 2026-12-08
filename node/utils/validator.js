export const validGameName = (gameName) => {
    if (!gameName || typeof gameName !== "string" || gameName === "." || gameName.includes("..") || gameName.includes("/") || gameName.includes("\\")) {
        return false
    }
    return true
}