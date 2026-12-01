import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api")
@CrossOrigin(origins = "*") // مهم جداً: يسمح لصفحتك بالاتصال بالخادم دون حظر
public class YouTubeUploadController {

    // ضع الـ Access Token الخاص بك هنا بين علامتي التنصيص
    private static final String YOUTUBE_ACCESS_TOKEN = " 4/0AUn6Hd_tqR4iFNtZ9qH_c56eelPfRVzeeHWRosNWkx6xOmgnqIQIru2wLdgD5aWwLkyU2w";

    @PostMapping("/upload-to-youtube")
    public ResponseEntity<?> uploadVideoToYouTube(
            @RequestParam("video") MultipartFile videoFile,
            @RequestParam(value = "text", defaultValue = "فيديو جديد من المنصة") String postText) {

        if (videoFile.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "لم يتم اختيار أي فيديو"));
        }

        try {
            String boundary = "Boundary_" + UUID.randomUUID().toString();

            // تنظيف النص لتجنب أي كسر في صيغة JSON
            String safeTitle = postText.replace("\"", "\\\"").replace("\n", " ");
            if (safeTitle.length() > 95) {
                safeTitle = safeTitle.substring(0, 95); // يوتيوب يحدد العنوان بـ 100 حرف كحد أقصى
            }

            // 1. تجهيز بيانات الفيديو
            String metadataJson = "{"
                    + "\"snippet\": {"
                    + "  \"title\": \"" + safeTitle + "\","
                    + "  \"description\": \"تم الرفع عبر منصتنا التجريبية\""
                    + "},"
                    + "\"status\": {"
                    + "  \"privacyStatus\": \"unlisted\""
                    + "}"
                    + "}";

            // 2. بناء طلب Multipart يجمع البيانات مع ملف الفيديو
            List<byte[]> byteArrays = new ArrayList<>();

            String part1 = "--" + boundary + "\r\n"
                    + "Content-Type: application/json; charset=UTF-8\r\n\r\n"
                    + metadataJson + "\r\n"
                    + "--" + boundary + "\r\n"
                    + "Content-Type: " + (videoFile.getContentType() != null ? videoFile.getContentType() : "video/mp4") + "\r\n\r\n";

            byteArrays.add(part1.getBytes(StandardCharsets.UTF_8));
            byteArrays.add(videoFile.getBytes());
            byteArrays.add(("\r\n--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8));

            // 3. إرسال الطلب إلى YouTube API
            HttpClient client = HttpClient.newHttpClient();
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create("https://googleapis.com"))
                    .header("Authorization", "Bearer " + YOUTUBE_ACCESS_TOKEN)
                    .header("Content-Type", "multipart/related; boundary=" + boundary)
                    .POST(HttpRequest.BodyPublishers.ofByteArrays(byteArrays))
                    .build();

            HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());

            if (response.statusCode() == 200 || response.statusCode() == 201) {
                return ResponseEntity.ok(Map.of(
                        "message", "تم الرفع بنجاح",
                        "youtubeResponse", response.body()
                ));
            } else {
                return ResponseEntity.status(response.statusCode()).body(Map.of(
                        "error", "فشل الرفع ليوتيوب",
                        "details", response.body()
                ));
            }

        } catch (Exception e) {
            return ResponseEntity.internalServerError().body(Map.of("error", e.getMessage()));
        }
    }
}
