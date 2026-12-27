import { describe, it, expect } from 'vitest';
import { extractYouTubeVideoId, getYouTubeEmbedUrl } from './videoEmbed';

describe('extractYouTubeVideoId', () => {
    it('extracts IDs from standard watch, short, embed, shorts, live, and nocookie URLs', () => {
        expect(extractYouTubeVideoId('https://www.youtube.com/watch?v=1HNp7ANZpnM')).toBe('1HNp7ANZpnM');
        expect(extractYouTubeVideoId('https://m.youtube.com/watch?v=a5oTG8c6wcM&t=42s')).toBe('a5oTG8c6wcM');
        expect(extractYouTubeVideoId('https://youtu.be/EjK-9ok7-ps?si=abc123')).toBe('EjK-9ok7-ps');
        expect(extractYouTubeVideoId('https://www.youtube.com/embed/Ox-Sc3YtuQM')).toBe('Ox-Sc3YtuQM');
        expect(extractYouTubeVideoId('https://www.youtube-nocookie.com/embed/TzyR2SAdV-I?rel=0')).toBe('TzyR2SAdV-I');
        expect(extractYouTubeVideoId('https://youtube.com/shorts/lH_U_R198mE')).toBe('lH_U_R198mE');
        expect(extractYouTubeVideoId('https://www.youtube.com/live/DMc3yNW9S_s')).toBe('DMc3yNW9S_s');
    });

    it('rejects non-YouTube URLs, spoofed hosts, unsafe schemes, and invalid IDs', () => {
        expect(extractYouTubeVideoId('https://download.giaiphapsangtao.com/file/alpha-studio/demo.mp4')).toBeNull();
        expect(extractYouTubeVideoId('https://evil.com/watch?v=12345678901')).toBeNull();
        expect(extractYouTubeVideoId('https://youtube.com.evil.com/watch?v=12345678901')).toBeNull();
        expect(extractYouTubeVideoId('javascript:alert(1)')).toBeNull();
        expect(extractYouTubeVideoId('https://www.youtube.com/watch?v=short')).toBeNull();
        expect(extractYouTubeVideoId('https://youtu.be/too_long_video_id')).toBeNull();
        expect(extractYouTubeVideoId('')).toBeNull();
    });
});

describe('getYouTubeEmbedUrl', () => {
    it('returns privacy-enhanced youtube-nocookie embed URL with rel=0', () => {
        expect(getYouTubeEmbedUrl('https://www.youtube.com/watch?v=Pj30fTpVoOk')).toBe(
            'https://www.youtube-nocookie.com/embed/Pj30fTpVoOk?rel=0'
        );
        expect(getYouTubeEmbedUrl('https://cdn.example.com/preview.mp4')).toBeNull();
    });
});
