package com.praxi.mobile;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class RhapsodyReferenceParserTest {

    @Test
    public void parsesOfficialNumericHeadingFormats() {
        String page = "Today's devotional\n"
                + "Further study\nActs 4:12; John 3:16; Isaiah 9:6-7\n"
                + "1-YEAR BIBLE READING PLAN\nRevelation 17; Zechariah 1-3\n"
                + "2-YEAR BIBLE READING PLAN\nRevelation 19:1-10; Zechariah 5-6\n";

        RhapsodyReferenceParser.StudyReferences result =
                RhapsodyReferenceParser.parse(page);

        assertTrue(result.isComplete());
        assertEquals("Acts 4:12; John 3:16; Isaiah 9:6-7", result.furtherStudy);
        assertEquals("Revelation 17; Zechariah 1-3", result.oneYear);
        assertEquals("Revelation 19:1-10; Zechariah 5-6", result.twoYear);
    }

    @Test
    public void parsesSpelledOutAndInlineHeadings() {
        String page = "Further Study: Romans 8:31-37; 2 Corinthians 2:14\n"
                + "One-Year Bible Reading Plan: Revelation 12; Micah 6-7\n"
                + "Two-Year Bible Reading Plan: Revelation 16:11-21; Zephaniah 3\n";

        RhapsodyReferenceParser.StudyReferences result =
                RhapsodyReferenceParser.parse(page);

        assertTrue(result.isComplete());
        assertEquals("Romans 8:31-37; 2 Corinthians 2:14", result.furtherStudy);
        assertEquals("Revelation 12; Micah 6-7", result.oneYear);
        assertEquals("Revelation 16:11-21; Zephaniah 3", result.twoYear);
    }

    @Test
    public void refusesToReportPartialExtractionAsComplete() {
        String page = "Further study\nActs 4:12\n"
                + "1-year bible reading plan\nRevelation 17\n";

        RhapsodyReferenceParser.StudyReferences result =
                RhapsodyReferenceParser.parse(page);

        assertFalse(result.isComplete());
        assertEquals("", result.twoYear);
    }

    @Test
    public void doesNotConsumeTheNextSectionHeadingAsAReference() {
        String page = "Further study\n\n"
                + "1-year bible reading plan\nRevelation 17\n"
                + "2-year bible reading plan\nRevelation 19\n";

        RhapsodyReferenceParser.StudyReferences result =
                RhapsodyReferenceParser.parse(page);

        assertEquals("", result.furtherStudy);
        assertTrue(result.oneYear.contains("Revelation 17"));
        assertTrue(result.twoYear.contains("Revelation 19"));
    }

    @Test
    public void parsesWhenResponsiveLayoutFlattensAllSectionsIntoOneLine() {
        String page = "Devotional title Further study Acts 4:12; John 3:16 "
                + "1-year bible reading plan Revelation 17; Zechariah 1-3 "
                + "2-year bible reading plan Revelation 19:1-10; Zechariah 5-6";

        RhapsodyReferenceParser.StudyReferences result =
                RhapsodyReferenceParser.parse(page);

        assertTrue(result.isComplete());
        assertEquals("Acts 4:12; John 3:16", result.furtherStudy);
        assertEquals("Revelation 17; Zechariah 1-3", result.oneYear);
        assertEquals("Revelation 19:1-10; Zechariah 5-6", result.twoYear);
    }
}
