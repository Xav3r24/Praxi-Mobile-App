package com.praxi.mobile;

import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Extracts the three scripture-reference sections from the visible text of a
 * Rhapsody of Realities devotional. Kept Android-independent so it can be
 * exercised by ordinary JVM unit tests.
 */
public final class RhapsodyReferenceParser {
    private RhapsodyReferenceParser() { }

    public static final class StudyReferences {
        public final String furtherStudy;
        public final String oneYear;
        public final String twoYear;

        private StudyReferences(String furtherStudy, String oneYear, String twoYear) {
            this.furtherStudy = furtherStudy;
            this.oneYear = oneYear;
            this.twoYear = twoYear;
        }

        public boolean isComplete() {
            return !furtherStudy.isEmpty() && !oneYear.isEmpty() && !twoYear.isEmpty();
        }
    }

    public static StudyReferences parse(String pageText) {
        return new StudyReferences(
                findReference(pageText, "further study"),
                findReference(pageText, "one year bible reading plan"),
                findReference(pageText, "two year bible reading plan")
        );
    }

    static String findReference(String pageText, String heading) {
        if (pageText == null || pageText.trim().isEmpty()) return "";
        String[] lines = pageText.replace("\r", "").split("\n");
        String target = heading.toLowerCase(Locale.US);

        for (int i = 0; i < lines.length; i++) {
            String raw = lines[i].trim();
            String normalized = normalize(raw);
            String prefixPattern;
            boolean match;

            if (target.startsWith("one year")) {
                match = normalized.equals("one year bible reading plan")
                        || normalized.equals("one year bible reading")
                        || normalized.equals("1 year bible reading plan")
                        || normalized.equals("1 year bible reading")
                        || normalized.startsWith("one year bible reading ")
                        || normalized.startsWith("1 year bible reading ");
                prefixPattern = "(?i)^\\s*(?:one|1)[\\s-]+year\\s+bible\\s+reading(?:\\s+plan)?\\s*[:：-]?\\s*";
            } else if (target.startsWith("two year")) {
                match = normalized.equals("two year bible reading plan")
                        || normalized.equals("two year bible reading")
                        || normalized.equals("2 year bible reading plan")
                        || normalized.equals("2 year bible reading")
                        || normalized.startsWith("two year bible reading ")
                        || normalized.startsWith("2 year bible reading ");
                prefixPattern = "(?i)^\\s*(?:two|2)[\\s-]+year\\s+bible\\s+reading(?:\\s+plan)?\\s*[:：-]?\\s*";
            } else {
                match = normalized.equals("further study") || normalized.startsWith("further study ");
                prefixPattern = "(?i)^\\s*further\\s+study\\s*[:：-]?\\s*";
            }

            if (!match) continue;

            String inline = raw.replaceFirst(prefixPattern, "").trim();
            if (!inline.isEmpty()) return limit(inline);

            for (int j = i + 1; j < lines.length; j++) {
                String candidate = lines[j].trim().replaceAll("\\s+", " ");
                if (candidate.isEmpty()) continue;
                String lower = normalize(candidate);
                if (isStudyHeading(lower)) break;
                return limit(candidate);
            }
        }
        // Some responsive layouts flatten adjacent blocks into one innerText line.
        // Fall back to section-boundary matching so those layouts still work.
        return findReferenceFromFlatText(pageText, target);
    }

    private static String findReferenceFromFlatText(String pageText, String target) {
        String flat = pageText.replace('\r', ' ').replace('\n', ' ')
                .replaceAll("\\s+", " ").trim();
        Pattern further = Pattern.compile("(?i)\\bfurther\\s+study\\b\\s*[:：-]?\\s*");
        Pattern oneYear = Pattern.compile("(?i)\\b(?:one|1)[\\s-]+year\\s+bible\\s+reading(?:\\s+plan)?\\b\\s*[:：-]?\\s*");
        Pattern twoYear = Pattern.compile("(?i)\\b(?:two|2)[\\s-]+year\\s+bible\\s+reading(?:\\s+plan)?\\b\\s*[:：-]?\\s*");
        Pattern current = target.startsWith("one year") ? oneYear
                : target.startsWith("two year") ? twoYear : further;
        Matcher headingMatch = current.matcher(flat);
        if (!headingMatch.find()) return "";

        int end = flat.length();
        Pattern[] boundaries = new Pattern[] { further, oneYear, twoYear };
        for (Pattern boundary : boundaries) {
            if (boundary == current) continue;
            Matcher next = boundary.matcher(flat);
            if (next.find(headingMatch.end())) end = Math.min(end, next.start());
        }
        if (end <= headingMatch.end()) return "";
        return limit(flat.substring(headingMatch.end(), end).trim());
    }

    private static String normalize(String value) {
        return value.toLowerCase(Locale.US)
                .replaceAll("[^a-z0-9 ]", " ")
                .replaceAll("\\s+", " ")
                .trim();
    }

    private static boolean isStudyHeading(String value) {
        return value.startsWith("further study")
                || value.startsWith("one year bible reading")
                || value.startsWith("1 year bible reading")
                || value.startsWith("two year bible reading")
                || value.startsWith("2 year bible reading");
    }

    private static String limit(String value) {
        return value.length() > 240 ? value.substring(0, 240).trim() : value;
    }
}
