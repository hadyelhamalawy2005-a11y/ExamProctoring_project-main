namespace ExamProctoring.Application.Exams.Import;

// Compatibility names used by the legacy DOCX parser.
public static class LegacyImportIssueCodes
{
    public const string TextMissing = ImportIssueCodes.TextMissing;
    public const string TextTooLong = ImportIssueCodes.TextTooLong;
    public const string TooFewOptions = ImportIssueCodes.TooFewOptions;
    public const string TooManyOptions = ImportIssueCodes.TooManyOptions;
    public const string OptionTextMissing = ImportIssueCodes.OptionTextMissing;
    public const string OptionTooLong = ImportIssueCodes.OptionTooLong;
    public const string DuplicateOptionText = ImportIssueCodes.DuplicateOptionText;
    public const string OptionLettersOutOfSequence = ImportIssueCodes.OptionLettersOutOfSequence;
    public const string NoCorrectAnswer = ImportIssueCodes.NoCorrectAnswer;
    public const string MultipleCorrectAnswers = ImportIssueCodes.MultipleCorrectAnswers;
    public const string AnswerNotMatchingOption = ImportIssueCodes.AnswerNotMatchingOption;
    public const string ConflictingAnswerMarkers = ImportIssueCodes.ConflictingAnswerMarkers;
    public const string AnswerWithoutOptions = ImportIssueCodes.AnswerWithoutOptions;
    public const string MarksMissing = ImportIssueCodes.MarksMissing;
    public const string MarksInvalid = ImportIssueCodes.MarksInvalid;
    public const string ModelAnswerTooLong = ImportIssueCodes.ModelAnswerTooLong;
    public const string UnsupportedContent = ImportIssueCodes.UnsupportedContent;
    public const string UnrecognizedLines = ImportIssueCodes.UnrecognizedLines;
    public const string AmbiguousSplit = ImportIssueCodes.AmbiguousSplit;
}
