// Grammar-forcing tự luận (free-response) question generator.
//
// Every free-response question blanks the GRAMMAR element of today's
// lesson — auxiliary/be form, verb inflection, article, preposition,
// comparative, modal, pronoun, quantifier, conditional form, passive
// participle, relative pronoun, linker… — never the vocabulary word.
// Today's word appears inside the sentence as context (slot {w}, quoted
// as a mention so any part of speech fits grammatically) and is
// highlighted in the UI; the learner must apply the lesson's form,
// decided by the subject / time marker / cue in the sentence.
//
// Each of the 90 lessons has 4 authored patterns with different
// subjects, time markers and answers, cycled by question seed so the
// 10 tự luận questions of a day vary. Pattern tuple:
// [prompt (contains _____ and {w}), answer, accepted ("|" separated
// extra answers, may be ""), cue (substring of prompt that decides the
// form, highlighted), reasonVi (why this form), wrongForm (common
// wrong answer to warn about)].
//
// Validated by tools/validate-grammar-questions.mjs.

import { normalizeGrammarAnswer, type GrammarLesson } from "./grammar";

export type GrammarPattern = [
  prompt: string,
  answer: string,
  accepted: string,
  cue: string,
  reasonVi: string,
  wrongForm: string,
];

export const GRAMMAR_PATTERNS: GrammarPattern[][] = [
  // 0 · Verb be (am/is/are)
  [
    ["The lesson about “{w}” _____ (be) easy today.", "is", "", "The lesson", "Chủ ngữ “the lesson” số ít nên be chia là “is”.", "are"],
    ["They _____ (be) ready to learn “{w}”.", "are", "", "They", "Chủ ngữ “they” đi với “are”.", "is"],
    ["I _____ (be) happy with the word “{w}”.", "am", "", "I", "Chủ ngữ “I” luôn đi với “am”.", "is"],
    ["The servers _____ (be) down now, so we cannot practise “{w}”.", "are", "", "servers", "“Servers” số nhiều và “now” là hiện tại nên dùng “are”.", "is"],
  ],
  // 1 · Subject pronouns & possessive adjectives
  [
    ["Anna forgot _____ notes on “{w}” at home.", "her", "", "Anna", "Notes của Anna (nữ) nên tính từ sở hữu là “her”, đứng trước danh từ.", "she"],
    ["We finished _____ homework about “{w}” early.", "our", "", "We", "Homework của “we” nên dùng “our” trước danh từ.", "us"],
    ["Tom and I are students; _____ class is learning “{w}”.", "our", "", "Tom and I", "“Tom and I” = we, nên sở hữu là “our”.", "us"],
    ["This is my brother. _____ laptop has the lesson on “{w}”.", "his", "", "brother", "Laptop của anh ấy (nam) nên dùng “his”.", "he"],
  ],
  // 2 · Articles a/an/the
  [
    ["She is _____ engineer who studies “{w}”.", "an", "", "engineer", "“Engineer” bắt đầu bằng âm nguyên âm nên dùng “an”.", "a"],
    ["Please close _____ door; we are learning “{w}”.", "the", "", "close", "Cánh cửa cụ thể mà cả hai đều biết nên dùng “the”.", "a"],
    ["I bought _____ new notebook for “{w}”.", "a", "", "new notebook", "Nhắc một cuốn sổ lần đầu, “new” bắt đầu bằng phụ âm nên dùng “a”.", "an"],
    ["It took _____ hour to learn “{w}”.", "an", "", "hour", "“Hour” có h câm, âm đầu là nguyên âm nên dùng “an”.", "a"],
  ],
  // 3 · Plural nouns
  [
    ["Two _____ (child) are learning “{w}” today.", "children", "", "Two", "“Child” số nhiều bất quy tắc là “children”.", "childs"],
    ["There are three _____ (box) of flashcards for “{w}”.", "boxes", "", "three", "“Box” tận cùng bằng x nên thêm “es”: boxes.", "boxs"],
    ["Many _____ (city) in Vietnam have classes about “{w}”.", "cities", "", "Many", "“City”: phụ âm + y đổi thành “ies”: cities.", "citys"],
    ["Her _____ (foot) hurt after the trip to learn “{w}”.", "feet", "", "hurt", "“Foot” số nhiều bất quy tắc là “feet” (động từ hurt không có s).", "foots"],
  ],
  // 4 · this/that/these/those
  [
    ["_____ book here is about “{w}”.", "this", "", "here", "Vật ở gần (“here”) và số ít (“book”) nên dùng “this”.", "these"],
    ["_____ books over there are about “{w}”.", "those", "", "over there", "Vật ở xa (“over there”) và số nhiều (“books”) nên dùng “those”.", "that"],
    ["Are _____ your notes on “{w}” here?", "these", "", "here", "Ở gần và số nhiều (“notes”) nên dùng “these”.", "this"],
    ["_____ is my favourite word: “{w}”.", "this", "", "favourite word", "Giới thiệu một từ duy nhất nên dùng “this is”.", "these"],
  ],
  // 5 · there is / there are
  [
    ["There _____ a lesson about “{w}” today.", "is", "", "a lesson", "Danh từ số ít “a lesson” nên dùng “there is”.", "are"],
    ["There _____ three examples of “{w}” in the book.", "are", "", "three examples", "Danh từ số nhiều nên dùng “there are”.", "is"],
    ["_____ there any homework on “{w}” tonight?", "is", "", "homework", "“Homework” không đếm được nên hỏi “is there”.", "are"],
    ["There _____ many words like “{w}” in English.", "are", "", "many words", "“Many words” số nhiều nên dùng “there are”.", "is"],
  ],
  // 6 · Present simple affirmative
  [
    ["She _____ (study) “{w}” every day.", "studies", "", "every day", "Thói quen “every day” + chủ ngữ she: study đổi thành “studies”.", "study"],
    ["They _____ (use) “{w}” at work every week.", "use", "", "They", "Chủ ngữ “they” dùng động từ nguyên mẫu “use”, không thêm s.", "uses"],
    ["The server _____ (restart) every night; today's word is “{w}”.", "restarts", "", "every night", "Chủ ngữ số ít “the server” + thói quen nên thêm s: “restarts”.", "restart"],
    ["I _____ (read) about “{w}” every morning.", "read", "", "I", "Chủ ngữ “I” dùng động từ nguyên mẫu “read”.", "reads"],
  ],
  // 7 · Present simple negative & questions
  [
    ["She _____ (not like) long lessons about “{w}”.", "doesn't like", "does not like", "She", "She phủ định dùng “doesn't” + động từ nguyên mẫu “like”.", "don't like"],
    ["_____ you understand “{w}”?", "do", "", "you", "Câu hỏi với “you” bắt đầu bằng “do”.", "does"],
    ["He _____ (not work) on Sundays; he studies “{w}” instead.", "doesn't work", "does not work", "He", "He phủ định: “doesn't work” — work giữ nguyên mẫu, không thêm s.", "doesn't works"],
    ["_____ the app save your progress on “{w}”?", "does", "", "the app", "Chủ ngữ số ít “the app” nên câu hỏi bắt đầu bằng “does”.", "do"],
  ],
  // 8 · Adverbs of frequency
  [
    ["She _____ studies “{w}” before work. (luôn luôn)", "always", "", "luôn luôn", "“Always” = luôn luôn, đứng trước động từ thường “studies”.", "is always"],
    ["They are _____ late for the “{w}” lesson. (không bao giờ)", "never", "", "không bao giờ", "“Never” = không bao giờ, đứng sau động từ be “are”.", "ever"],
    ["He _____ forgets the word “{w}”. (thường xuyên)", "often", "", "thường xuyên", "“Often” = thường xuyên, đứng trước động từ thường “forgets”.", "is often"],
    ["We _____ practise “{w}” on Sundays. (thỉnh thoảng)", "sometimes", "", "thỉnh thoảng", "“Sometimes” = thỉnh thoảng, đứng trước động từ thường “practise”.", "some times"],
  ],
  // 9 · Present continuous
  [
    ["Look! She _____ (learn) “{w}” right now.", "is learning", "", "right now", "“Right now” = đang xảy ra: is + V-ing.", "learns"],
    ["They _____ (work) on “{w}” at the moment.", "are working", "", "at the moment", "“At the moment” + they: are + V-ing.", "works"],
    ["I _____ (not listen) to the “{w}” lesson now.", "am not listening", "'m not listening", "now", "I phủ định tiếp diễn: “am not” + V-ing.", "don't listen"],
    ["Why _____ you crying about “{w}”?", "are", "", "crying", "Đang khóc (V-ing) với chủ ngữ you nên trợ động từ là “are”.", "is"],
  ],
  // 10 · Present simple vs continuous
  [
    ["She usually _____ (study) “{w}” at night, but tonight she is resting.", "studies", "", "usually", "“Usually” = thói quen nên hiện tại đơn “studies”, khác với tối nay đang nghỉ.", "is studying"],
    ["Be quiet! The baby _____ (sleep); we will learn “{w}” later.", "is sleeping", "", "Be quiet", "Đang ngủ ngay lúc này nên hiện tại tiếp diễn “is sleeping”.", "sleeps"],
    ["Water _____ (boil) at 100°C; today's word is “{w}”.", "boils", "", "100°C", "Sự thật khoa học dùng hiện tại đơn “boils”.", "is boiling"],
    ["Look, it _____ (rain) now, so we learn “{w}” at home.", "is raining", "", "Look", "“Look” + now: đang mưa nên “is raining”.", "rains"],
  ],
  // 11 · can / can't
  [
    ["She _____ speak English and use “{w}” well. (có thể)", "can", "", "có thể", "Khả năng dùng “can” + động từ nguyên mẫu “speak”.", "cans"],
    ["I _____ swim, but I can learn “{w}”. (không thể)", "can't", "cannot|can not", "không thể", "Không có khả năng dùng “can't” + động từ nguyên mẫu.", "don't can"],
    ["_____ you help me with “{w}”, please?", "can", "", "please", "Nhờ vả lịch sự: “Can you help…?”", "are"],
    ["He _____ drive yet; he is only 16, but he knows “{w}”. (chưa thể)", "can't", "cannot|can not", "only 16", "Chưa đủ tuổi nên không thể lái: “can't drive”.", "doesn't can"],
  ],
  // 12 · Imperatives & let's
  [
    ["_____ the door, please; we are learning “{w}”. (Đóng)", "close", "", "please", "Câu mệnh lệnh bắt đầu bằng động từ nguyên mẫu “close”.", "closing"],
    ["_____ study “{w}” together tonight. (Hãy cùng)", "let's", "let us", "together", "Rủ cùng làm: “Let's” + động từ nguyên mẫu.", "let"],
    ["Don't _____ (touch) my notes on “{w}”.", "touch", "", "Don't", "Sau “don't” dùng động từ nguyên mẫu “touch”.", "touches"],
    ["_____ quiet, please; the “{w}” lesson is starting. (Hãy)", "be", "", "quiet", "Mệnh lệnh với tính từ dùng “be”: Be quiet!", "are"],
  ],
  // 13 · Possessive 's
  [
    ["This is Anna_____ laptop; it has the “{w}” lesson.", "'s", "", "Anna", "Sở hữu của một người: Anna + 's.", "s'"],
    ["These are the _____ (girls) notebooks about “{w}”. (của các bạn nữ)", "girls'", "", "các bạn nữ", "Số nhiều đã tận cùng bằng s nên chỉ thêm dấu ': girls'.", "girl's"],
    ["_____ (Tom) sister teaches “{w}”.", "tom's", "", "sister", "Chị/em của Tom: “Tom's sister”.", "toms"],
    ["The _____ (children) teacher uses “{w}” in class.", "children's", "", "children", "“Children” số nhiều không tận cùng s nên thêm 's: children's.", "childrens'"],
  ],
  // 14 · Prepositions of place
  [
    ["The book about “{w}” is _____ the table.", "on", "", "table", "Trên bề mặt bàn dùng “on the table”.", "in"],
    ["She is _____ the classroom learning “{w}”.", "in", "", "classroom", "Bên trong không gian kín dùng “in the classroom”.", "on"],
    ["The cat is hiding _____ the bed; today's word is “{w}”. (dưới)", "under", "below", "dưới", "Dưới gầm giường dùng “under the bed”.", "down"],
    ["The bank is _____ the school where we learn “{w}”. (bên cạnh)", "next to", "beside", "bên cạnh", "Bên cạnh dùng “next to” (hoặc beside).", "near to"],
  ],
  // 15 · Prepositions of time
  [
    ["The “{w}” lesson starts _____ 7 p.m.", "at", "", "7 p.m.", "Giờ cụ thể dùng “at”: at 7 p.m.", "in"],
    ["We study “{w}” _____ Mondays.", "on", "", "Mondays", "Thứ trong tuần dùng “on”: on Mondays.", "in"],
    ["She was born _____ 1999; today's word is “{w}”.", "in", "", "1999", "Năm dùng “in”: in 1999.", "at"],
    ["I practise “{w}” _____ the morning.", "in", "", "the morning", "Buổi trong ngày dùng “in the morning”.", "at"],
  ],
  // 16 · Question words
  [
    ["_____ is your name? Today's word is “{w}”.", "what", "", "name", "Hỏi thông tin (tên) dùng “what”.", "who"],
    ["_____ do you live? We learn “{w}” online.", "where", "", "live", "Hỏi nơi chốn dùng “where”.", "what"],
    ["_____ did you learn “{w}”? — Yesterday.", "when", "", "Yesterday", "Câu trả lời là thời gian nên hỏi “when”.", "where"],
    ["_____ is she late for the “{w}” lesson? — Because of traffic.", "why", "", "Because", "Câu trả lời bắt đầu “because” nên hỏi lý do bằng “why”.", "what"],
  ],
  // 17 · like/love/hate + -ing
  [
    ["She loves _____ (learn) new words like “{w}”.", "learning", "to learn", "loves", "Sau love dùng V-ing (learning) — dạng bài này luyện.", "learns"],
    ["They hate _____ (wait) for the “{w}” lesson.", "waiting", "to wait", "hate", "Sau hate dùng V-ing: waiting.", "waits"],
    ["I like _____ (read) about “{w}” before bed.", "reading", "to read", "like", "Sau like dùng V-ing: reading.", "reads"],
    ["He doesn't like _____ (get up) early to study “{w}”.", "getting up", "to get up", "doesn't like", "Sau like dùng V-ing: getting up.", "gets up"],
  ],
  // 18 · Countable/uncountable; some/any
  [
    ["Would you like _____ tea while we learn “{w}”?", "some", "", "Would you like", "Lời mời dùng “some” dù là câu hỏi.", "any"],
    ["I don't have _____ money for the “{w}” book.", "any", "", "don't", "Câu phủ định dùng “any”.", "some"],
    ["Is there _____ milk left? Today's word is “{w}”.", "any", "", "Is there", "Câu hỏi thông thường dùng “any”.", "some"],
    ["She bought _____ apples and learned “{w}”.", "some", "", "bought", "Câu khẳng định dùng “some”.", "any"],
  ],
  // 19 · How much / How many
  [
    ["How _____ students are learning “{w}”?", "many", "", "students", "“Students” đếm được số nhiều nên “how many”.", "much"],
    ["How _____ time do we have for “{w}”?", "much", "", "time", "“Time” không đếm được nên “how much”.", "many"],
    ["How _____ money does the “{w}” course cost?", "much", "", "money", "“Money” không đếm được nên “how much”.", "many"],
    ["How _____ words like “{w}” do you know?", "many", "", "words", "“Words” đếm được nên “how many”.", "much"],
  ],
  // 20 · Object pronouns
  [
    ["I like Anna; I often study “{w}” with _____.", "her", "", "Anna", "Sau giới từ “with” dùng đại từ tân ngữ “her”.", "she"],
    ["This book is for Tom; please give it to _____. Today's word: “{w}”.", "him", "", "Tom", "Sau “to” dùng tân ngữ “him”.", "he"],
    ["We are ready; please teach _____ “{w}” now.", "us", "", "We", "Tân ngữ của teach là “us”, không phải we.", "we"],
    ["The lesson is hard, but I enjoy _____. Today's word: “{w}”.", "it", "", "lesson", "Tân ngữ chỉ vật số ít là “it”.", "its"],
  ],
  // 21 · Past simple: was/were
  [
    ["She _____ (be) tired after the “{w}” lesson yesterday.", "was", "", "yesterday", "“Yesterday” + chủ ngữ she: be quá khứ là “was”.", "were"],
    ["They _____ (be) at home last night learning “{w}”.", "were", "", "last night", "“Last night” + they: “were”.", "was"],
    ["I _____ (be) happy with “{w}” yesterday.", "was", "", "yesterday", "I ở quá khứ đi với “was”.", "were"],
    ["The servers _____ (be) down last night, so no “{w}” lesson.", "were", "", "servers", "“Servers” số nhiều + last night nên “were”.", "was"],
  ],
  // 22 · Past simple regular
  [
    ["She _____ (study) “{w}” yesterday evening.", "studied", "", "yesterday", "Quá khứ: study đổi y thành i + ed: “studied”.", "studyed"],
    ["They _____ (watch) a video about “{w}” last night.", "watched", "", "last night", "“Last night” nên quá khứ thêm ed: watched.", "watch"],
    ["He _____ (stop) the car to read about “{w}” yesterday.", "stopped", "", "yesterday", "“Stop” gấp đôi p rồi thêm ed: stopped.", "stoped"],
    ["We _____ (play) a game with “{w}” last Sunday.", "played", "", "last Sunday", "Nguyên âm + y giữ nguyên y: played.", "plaied"],
  ],
  // 23 · Past simple irregular
  [
    ["She _____ (go) to class to learn “{w}” yesterday.", "went", "", "yesterday", "“Go” quá khứ bất quy tắc là “went”.", "goed"],
    ["They _____ (buy) a book about “{w}” last week.", "bought", "", "last week", "“Buy” quá khứ là “bought”.", "buyed"],
    ["He _____ (see) the word “{w}” in a film last night.", "saw", "", "last night", "“See” quá khứ là “saw”.", "seed"],
    ["I _____ (write) three sentences with “{w}” yesterday.", "wrote", "", "yesterday", "“Write” quá khứ là “wrote”.", "writed"],
  ],
  // 24 · be going to
  [
    ["We _____ (visit) Hanoi next month and practise “{w}”.", "are going to visit", "", "next month", "Kế hoạch tương lai với we: are going to + V.", "are go to visit"],
    ["Look at those clouds! It _____ (rain); let's learn “{w}” indoors.", "is going to rain", "", "clouds", "Có dấu hiệu trước mắt (mây đen) nên “is going to rain”.", "will rains"],
    ["She _____ (study) “{w}” tonight; she already made a plan.", "is going to study", "", "already made a plan", "Đã có kế hoạch nên “is going to study”.", "goes to study"],
    ["I _____ (not buy) that book about “{w}” tomorrow.", "am not going to buy", "'m not going to buy", "tomorrow", "I phủ định kế hoạch: am not going to + V.", "don't going to buy"],
  ],
  // 25 · Comparative adjectives
  [
    ["This lesson on “{w}” is _____ (easy) than yesterday's.", "easier", "", "than", "“Than” báo so sánh hơn; easy đổi thành “easier”.", "more easy"],
    ["English is _____ (interesting) than I thought; today's word is “{w}”.", "more interesting", "", "than", "Tính từ dài dùng “more + adj” khi so sánh hơn.", "interestinger"],
    ["My new phone is _____ (fast) than the old one for learning “{w}”.", "faster", "", "than", "Tính từ ngắn thêm er: faster.", "more fast"],
    ["Her score on “{w}” is _____ (good) than mine.", "better", "", "than", "“Good” so sánh hơn bất quy tắc là “better”.", "gooder"],
  ],
  // 26 · Superlative adjectives
  [
    ["This is the _____ (easy) lesson about “{w}” in the book.", "easiest", "", "in the book", "So sánh nhất trong nhóm: the + easiest.", "most easy"],
    ["She is the _____ (good) student at “{w}” in our class.", "best", "", "in our class", "“Good” so sánh nhất là “best”, đi với the.", "goodest"],
    ["That was the _____ (interesting) word — “{w}” — of the week.", "most interesting", "", "of the week", "Tính từ dài so sánh nhất: the most interesting.", "interestingest"],
    ["Mount Everest is the _____ (high) mountain; today's word is “{w}”.", "highest", "", "Mount Everest", "Cao nhất thế giới: the highest.", "most high"],
  ],
  // 27 · Past continuous
  [
    ["At 8 p.m. last night, she _____ (study) “{w}”.", "was studying", "", "At 8 p.m. last night", "Tại một thời điểm quá khứ đang làm: was + V-ing.", "is studying"],
    ["They _____ (play) football at 5 yesterday; today's word is “{w}”.", "were playing", "", "at 5 yesterday", "They tại thời điểm quá khứ: were + V-ing.", "was playing"],
    ["I _____ (not sleep) at midnight; I was learning “{w}”.", "was not sleeping", "wasn't sleeping", "at midnight", "I phủ định quá khứ tiếp diễn: was not + V-ing.", "didn't sleeping"],
    ["What _____ you doing at 9 last night? — Learning “{w}”.", "were", "", "last night", "You + doing ở quá khứ nên trợ động từ “were”.", "was"],
  ],
  // 28 · Past simple vs continuous
  [
    ["While I _____ (study) “{w}”, the phone rang.", "was studying", "", "While", "“While” + hành động dài đang diễn ra: was studying, bị “rang” cắt ngang.", "study"],
    ["She was cooking when he _____ (call) about “{w}”.", "called", "", "when", "Hành động ngắn cắt ngang dùng quá khứ đơn “called”.", "was calling"],
    ["They _____ (watch) TV when the “{w}” lesson started.", "were watching", "", "started", "Hành động nền dài: were watching, bị “started” cắt ngang.", "watch"],
    ["He fell asleep while he _____ (read) about “{w}”.", "was reading", "", "while", "“While” + hành động dài: was reading.", "reads"],
  ],
  // 29 · Present perfect ever/never
  [
    ["Have you ever _____ (use) the word “{w}” at work?", "used", "", "ever", "Have + ever + V3: used.", "use"],
    ["She has never _____ (visit) Hanoi; today's word is “{w}”.", "visited", "", "never", "Has + never + V3: visited.", "visit"],
    ["Have they ever _____ (try) learning “{w}” online?", "tried", "", "ever", "Have + ever + V3: tried (try → tried).", "try"],
    ["He has never _____ (eat) pho; today's word is “{w}”.", "eaten", "", "never", "“Eat” V3 là “eaten” sau has never.", "ate"],
  ],
  // 30 · Present perfect just/already/yet
  [
    ["She has just _____ (finish) the “{w}” lesson.", "finished", "", "just", "Has + just + V3: finished.", "finish"],
    ["I have already _____ (learn) “{w}” today.", "learned", "learnt", "already", "Have + already + V3: learned.", "learn"],
    ["Have you finished the “{w}” homework _____?", "yet", "", "Have you finished", "Câu hỏi hiện tại hoàn thành dùng “yet” ở cuối câu.", "already"],
    ["He hasn't called about “{w}” _____.", "yet", "", "hasn't", "Câu phủ định dùng “yet” ở cuối câu.", "already"],
  ],
  // 31 · Present perfect vs past simple
  [
    ["I _____ (lose) my keys yesterday; today's word is “{w}”.", "lost", "", "yesterday", "“Yesterday” là thời điểm xác định nên quá khứ đơn “lost”, không dùng have.", "have lost"],
    ["She has just _____ (arrive) for the “{w}” lesson.", "arrived", "", "just", "“Just” đi với hiện tại hoàn thành: has just arrived.", "arrive"],
    ["We _____ (meet) Anna last week and learned “{w}”.", "met", "", "last week", "“Last week” nên quá khứ đơn “met”.", "have met"],
    ["He has _____ (break) his phone, so he cannot practise “{w}” now.", "broken", "", "now", "Kết quả ở hiện tại (now không dùng được): has broken.", "broke"],
  ],
  // 32 · for / since
  [
    ["I have lived here _____ 2020 and study “{w}” every day.", "since", "", "2020", "“2020” là mốc thời gian nên dùng “since”.", "for"],
    ["She has studied “{w}” _____ three years.", "for", "", "three years", "“Three years” là khoảng thời gian nên dùng “for”.", "since"],
    ["They have worked here _____ last June; today's word is “{w}”.", "since", "", "last June", "“Last June” là mốc nên dùng “since”.", "for"],
    ["He has waited _____ two hours to ask about “{w}”.", "for", "", "two hours", "“Two hours” là khoảng nên dùng “for”.", "since"],
  ],
  // 33 · will
  [
    ["I promise I _____ help you learn “{w}”.", "will", "", "promise", "Lời hứa dùng “will” + động từ nguyên mẫu.", "will to"],
    ["The phone is ringing. I _____ answer it; today's word is “{w}”.", "will", "'ll", "ringing", "Quyết định ngay lúc nói dùng “will answer”.", "am"],
    ["She thinks it _____ rain tomorrow, so no trip; we learn “{w}” at home.", "will", "", "thinks", "Dự đoán theo ý kiến (thinks) dùng “will rain”.", "wills"],
    ["Don't worry, we _____ (not tell) anyone about “{w}”.", "will not tell", "won't tell", "Don't worry", "Lời hứa phủ định: will not / won't + V.", "will not to tell"],
  ],
  // 34 · will vs going to
  [
    ["Watch out! You _____ (drop) your phone with the “{w}” lesson.", "are going to drop", "", "Watch out", "Sắp xảy ra và có dấu hiệu trước mắt nên “are going to drop”.", "will drops"],
    ["I promise I _____ (call) you after the “{w}” lesson.", "will call", "'ll call", "promise", "Lời hứa dùng “will call”.", "am going to calls"],
    ["We bought tickets; we _____ (fly) to Hanoi next week and practise “{w}”.", "are going to fly", "", "bought tickets", "Đã mua vé = kế hoạch có sẵn nên “are going to fly”.", "flys"],
    ["A: I'm thirsty. B: I _____ (get) you some water; then we learn “{w}”.", "will get", "'ll get", "thirsty", "Quyết định tức thì khi nghe bạn khát: “will get”.", "am going to gets"],
  ],
  // 35 · Present continuous for arrangements
  [
    ["We _____ (meet) Anna at 7 tonight to study “{w}”.", "are meeting", "", "at 7 tonight", "Đã hẹn giờ cụ thể tối nay: are meeting.", "meet"],
    ["She _____ (fly) to Hanoi tomorrow morning; her ticket is booked. Today's word: “{w}”.", "is flying", "", "ticket is booked", "Vé đã đặt = lịch hẹn cố định: is flying.", "fly"],
    ["I _____ (have) lunch with my teacher tomorrow to ask about “{w}”.", "am having", "", "tomorrow", "Đã hẹn ăn trưa ngày mai: am having.", "have"],
    ["They _____ (move) house next weekend, so no “{w}” lesson.", "are moving", "", "next weekend", "Kế hoạch cố định cuối tuần sau: are moving.", "moves"],
  ],
  // 36 · Zero conditional
  [
    ["If you heat ice, it _____. Today's word: “{w}”.", "melts", "", "If you heat", "Sự thật luôn đúng: If + hiện tại, hiện tại (melts).", "will melts"],
    ["If water _____ (reach) 100°C, it boils; today's word is “{w}”.", "reaches", "", "boils", "Mệnh đề If của sự thật dùng hiện tại đơn “reaches”.", "will reach"],
    ["Plants die if they _____ (not get) water; today's word is “{w}”.", "don't get", "do not get", "die", "Sự thật: if + don't get, cây chết.", "won't gets"],
    ["If I _____ (press) this button, the “{w}” lesson starts.", "press", "", "starts", "Kết quả luôn xảy ra: If + press, starts.", "will press"],
  ],
  // 37 · First conditional
  [
    ["If it rains tomorrow, we _____ (stay) home and learn “{w}”.", "will stay", "", "tomorrow", "Điều kiện có thể xảy ra: If + hiện tại, will + V.", "would stay"],
    ["If you _____ (study) “{w}” tonight, you will remember it.", "study", "", "will remember", "Mệnh đề If dùng hiện tại đơn “study”, không dùng will.", "will study"],
    ["She will call you if she _____ (finish) the “{w}” lesson early.", "finishes", "", "will call", "Sau if với she: finishes.", "will finish"],
    ["If they don't hurry, they _____ (miss) the bus to the “{w}” class.", "will miss", "", "don't hurry", "Mệnh đề chính dùng will miss.", "would missed"],
  ],
  // 38 · should / shouldn't
  [
    ["You _____ rest; you look tired from studying “{w}”. (nên)", "should", "", "tired", "Lời khuyên dùng “should” + động từ nguyên mẫu.", "should to"],
    ["She _____ (not drink) coffee at night; she cannot sleep to learn “{w}”.", "shouldn't drink", "should not drink", "at night", "Khuyên không nên: shouldn't + V.", "doesn't should"],
    ["_____ I bring my notebook for “{w}”? — Yes, good idea.", "should", "", "good idea", "Hỏi lời khuyên: “Should I…?”", "do"],
    ["He _____ apologise for missing the “{w}” lesson. (nên)", "should", "", "apologise", "Nên xin lỗi: should apologise.", "shoulds"],
  ],
  // 39 · must / have to / don't have to
  [
    ["You _____ wear a helmet; it is the law. Today's word: “{w}”.", "must", "", "law", "Luật bắt buộc dùng “must” + V nguyên mẫu.", "must to"],
    ["She _____ (work) tomorrow; her boss said so. Then she learns “{w}”.", "has to work", "must work", "boss said", "She bắt buộc làm: has to work.", "have to work"],
    ["We don't _____ hurry; the “{w}” lesson starts at 9. (không cần)", "have to", "", "không cần", "“Don't have to” = không cần, khác hẳn mustn't (cấm).", "mustn't"],
    ["Students _____ (not use) phones in the exam about “{w}”. (cấm)", "must not use", "mustn't use", "cấm", "Cấm dùng điện thoại: mustn't use.", "don't have to use"],
  ],
  // 40 · might / may
  [
    ["It _____ rain later; take an umbrella to the “{w}” class. (có thể, không chắc)", "might", "may", "không chắc", "Khả năng không chắc dùng “might” + V.", "mights"],
    ["She _____ (come) to the “{w}” lesson tonight, but she is not sure.", "might come", "may come", "not sure", "Không chắc nên “might come”.", "might comes"],
    ["_____ I ask a question about “{w}”? (xin phép lịch sự)", "may", "can|could", "xin phép", "Xin phép lịch sự: “May I…?”", "do"],
    ["He _____ (be) at home now; I'm not certain. Today's word: “{w}”.", "might be", "may be", "not certain", "Không chắc chắn nên “might be”.", "might is"],
  ],
  // 41 · Verb + to-infinitive
  [
    ["She wants _____ (learn) “{w}” this year.", "to learn", "", "wants", "Sau want dùng to + V: to learn.", "learning"],
    ["They decided _____ (study) “{w}” online.", "to study", "", "decided", "Sau decide dùng to + V: to study.", "studying"],
    ["He promised _____ (help) me with “{w}”.", "to help", "", "promised", "Sau promise dùng to + V: to help.", "helping"],
    ["I hope _____ (visit) Hanoi and use “{w}” there.", "to visit", "", "hope", "Sau hope dùng to + V: to visit.", "visiting"],
  ],
  // 42 · Verb + -ing
  [
    ["She enjoys _____ (learn) words like “{w}”.", "learning", "", "enjoys", "Sau enjoy bắt buộc V-ing: learning.", "to learn"],
    ["They finished _____ (study) “{w}” at 9.", "studying", "", "finished", "Sau finish dùng V-ing: studying.", "to study"],
    ["He avoids _____ (use) his phone while learning “{w}”.", "using", "", "avoids", "Sau avoid dùng V-ing: using.", "to use"],
    ["I don't mind _____ (wait) for the “{w}” lesson.", "waiting", "", "don't mind", "Sau mind dùng V-ing: waiting.", "to wait"],
  ],
  // 43 · Defining relative clauses
  [
    ["The woman _____ teaches “{w}” is my sister.", "who", "that", "woman", "Mệnh đề quan hệ chỉ người làm chủ ngữ: who.", "which"],
    ["This is the book _____ explains “{w}” clearly.", "that", "which", "book", "Chỉ vật dùng that/which.", "who"],
    ["Hanoi is the city _____ I live and learn “{w}”.", "where", "", "city", "Chỉ nơi chốn dùng where.", "which"],
    ["The man _____ you met yesterday knows “{w}”.", "who", "that|whom", "man", "Chỉ người làm tân ngữ: who/that.", "which"],
  ],
  // 44 · Passive present & past simple
  [
    ["English _____ (speak) in many countries; today's word is “{w}”.", "is spoken", "", "English", "Bị động hiện tại: is + V3 (spoken).", "speaks"],
    ["The “{w}” lesson _____ (record) yesterday.", "was recorded", "", "yesterday", "Bài học được ghi lại hôm qua: was recorded.", "recorded"],
    ["These phones _____ (make) in Vietnam; today's word is “{w}”.", "are made", "", "phones", "Chủ ngữ số nhiều bị động: are made.", "is made"],
    ["The bridge _____ (build) in 1990; today's word is “{w}”.", "was built", "", "1990", "Được xây năm 1990: was built.", "built"],
  ],
  // 45 · as ... as
  [
    ["This lesson on “{w}” is as easy _____ yesterday's.", "as", "", "as easy", "Cấu trúc so sánh bằng: as + adj + as.", "than"],
    ["She is not as tall _____ her brother; today's word is “{w}”.", "as", "", "not as tall", "Phủ định so sánh bằng vẫn là as...as.", "then"],
    ["He runs as fast _____ a horse; today's word is “{w}”.", "as", "", "as fast", "As + trạng từ + as.", "than"],
    ["Your score on “{w}” is as good _____ mine.", "as", "", "as good", "As good as = tốt bằng.", "like"],
  ],
  // 46 · Quantifiers
  [
    ["There are a _____ students learning “{w}” today. (một vài, đếm được)", "few", "", "students", "“A few” + danh từ đếm được số nhiều.", "little"],
    ["I have a _____ time to practise “{w}”. (một chút)", "little", "", "time", "“A little” + danh từ không đếm được (time).", "few"],
    ["She doesn't have _____ money for the “{w}” book.", "much", "", "money", "Phủ định với money không đếm được: much.", "many"],
    ["How _____ words like “{w}” do you know? — Lots.", "many", "", "words", "Words đếm được nên how many.", "much"],
  ],
  // 47 · too / enough
  [
    ["This bag is _____ heavy to carry to the “{w}” class. (quá)", "too", "", "heavy to carry", "Quá nặng để mang: too + adj + to V.", "enough"],
    ["She is old _____ to drive; today's word is “{w}”.", "enough", "", "old", "Đủ tuổi: adj + enough + to V.", "too"],
    ["I don't have _____ time to learn “{w}” today. (đủ)", "enough", "", "time", "Đủ thời gian: enough + danh từ.", "too"],
    ["The coffee is _____ hot to drink before the “{w}” lesson. (quá)", "too", "", "hot to drink", "Quá nóng để uống: too hot to drink.", "enough"],
  ],
  // 48 · Adverbs of manner
  [
    ["She speaks English _____ (slow) when she explains “{w}”.", "slowly", "", "speaks", "Bổ nghĩa cho động từ speaks cần trạng từ slowly.", "slow"],
    ["He drives _____ (careful) to the “{w}” class.", "carefully", "", "drives", "Bổ nghĩa cho drives: carefully.", "careful"],
    ["They worked _____ (hard) to learn “{w}”.", "hard", "", "worked", "“Hard” vừa là tính từ vừa trạng từ; “hardly” nghĩa là hầu như không.", "hardly"],
    ["She sings _____ (beautiful); today's word is “{w}”.", "beautifully", "", "sings", "Bổ nghĩa cho sings: beautifully.", "beautiful"],
  ],
  // 49 · used to
  [
    ["I _____ (play) football every day when I was young; now I study “{w}”.", "used to play", "", "when I was young", "Thói quen quá khứ đã bỏ: used to + V.", "use to play"],
    ["She _____ (live) in Hue before she moved here to learn “{w}”.", "used to live", "", "before she moved", "Trước đây từng sống: used to live.", "was used to live"],
    ["Did you _____ (smoke) before? Today's word: “{w}”.", "use to smoke", "", "Did you", "Sau did, used to mất d: use to smoke.", "used to smoke"],
    ["They didn't _____ (study) English, but now they learn “{w}” daily.", "use to study", "", "didn't", "Phủ định: didn't use to + V.", "used to study"],
  ],
  // 50 · Everyday phrasal verbs
  [
    ["Please turn _____ the light; we are learning “{w}”. (bật)", "on", "", "bật", "Bật đèn là “turn on”.", "up"],
    ["I get _____ at 6 every day to study “{w}”. (thức dậy)", "up", "", "thức dậy", "Thức dậy là “get up”.", "on"],
    ["She looks _____ her little brother while learning “{w}”. (trông nom)", "after", "", "trông nom", "Trông nom là “look after”, khác look for (tìm).", "for"],
    ["Don't give _____; “{w}” is hard but you can learn it. (bỏ cuộc)", "up", "", "bỏ cuộc", "Bỏ cuộc là “give up”.", "off"],
  ],
  // 51 · Prepositions of movement
  [
    ["She walked _____ the classroom to learn “{w}”. (vào trong)", "into", "", "vào trong", "Chuyển động vào trong dùng “into”.", "in"],
    ["The cat jumped _____ the table; today's word is “{w}”. (lên trên)", "onto", "on", "lên trên", "Nhảy lên trên mặt bàn: onto.", "into"],
    ["He ran _____ the street to catch the bus to “{w}” class. (băng qua)", "across", "", "băng qua", "Băng qua đường dùng “across”.", "through"],
    ["They travelled _____ Hanoi to Hue learning “{w}” on the train. (từ)", "from", "", "to Hue", "Từ...đến: from Hanoi to Hue.", "since"],
  ],
  // 52 · some/any/no compounds
  [
    ["I can't see _____ in the dark room; today's word is “{w}”.", "anything", "", "can't", "Câu phủ định dùng anything, tránh phủ định kép với nothing.", "nothing"],
    ["_____ called you about “{w}” this morning. (Ai đó)", "someone", "somebody", "Ai đó", "Câu khẳng định, ai đó: someone.", "anyone"],
    ["There is _____ in the classroom; everyone went home. Today's word: “{w}”. (không ai)", "nobody", "no one", "không ai", "Không ai ở đó: nobody.", "anybody"],
    ["Did you buy _____ for the “{w}” lesson?", "anything", "", "Did you", "Câu hỏi thông thường dùng anything.", "something"],
  ],
  // 53 · both/either/neither; all/none
  [
    ["_____ Anna and Tom are learning “{w}”. (Cả hai)", "both", "", "and", "Cả hai người: Both...and.", "either"],
    ["You can take _____ the bus or the train to “{w}” class.", "either", "", "or", "Một trong hai: either...or.", "both"],
    ["_____ she nor he knows “{w}” yet.", "neither", "", "nor", "Không ai trong hai: Neither...nor.", "either"],
    ["_____ of my parents speak English; today's word is “{w}”. (Cả hai)", "both", "", "parents", "Hai bố mẹ: both of.", "all"],
  ],
  // 54 · Reflexive pronouns
  [
    ["She taught _____ English words like “{w}”. (tự mình)", "herself", "", "She", "Tự dạy mình: herself.", "her"],
    ["Be careful! Don't cut _____; today's word is “{w}”.", "yourself", "", "Don't", "Mệnh lệnh với you: yourself.", "you"],
    ["They enjoyed _____ at the “{w}” party.", "themselves", "", "They", "Họ tự vui: themselves.", "theirselves"],
    ["He looked at _____ in the mirror before the “{w}” lesson.", "himself", "", "mirror", "Nhìn chính mình trong gương: himself.", "him"],
  ],
  // 55 · So / Neither agreeing
  [
    ["A: I love learning “{w}”. B: So _____ I.", "do", "", "love", "Đồng tình khẳng định hiện tại đơn: So do I.", "am"],
    ["A: She can't swim. B: Neither _____ I. Today's word: “{w}”.", "can", "", "can't", "Đồng tình phủ định với can: Neither can I.", "do"],
    ["A: They were tired after “{w}”. B: So _____ we.", "were", "", "were tired", "Đồng tình với were: So were we.", "did"],
    ["A: He doesn't like coffee. B: Neither _____ she. Today's word: “{w}”.", "does", "", "doesn't like", "Đồng tình phủ định hiện tại đơn: Neither does she.", "is"],
  ],
  // 56 · Articles: the vs zero
  [
    ["She plays _____ piano and studies “{w}”.", "the", "", "piano", "Nhạc cụ dùng the: play the piano.", "a"],
    ["_____ sun rises in the east; today's word is “{w}”.", "the", "", "sun", "Vật duy nhất dùng the: the sun.", "a"],
    ["She is _____ best student at “{w}” in class.", "the", "", "best", "So sánh nhất đi với the: the best.", "a"],
    ["_____ English is spoken in many countries; today's word is “{w}”. (ngôn ngữ, không mạo từ — gõ “—”)", "—", "-|nothing|no article", "ngôn ngữ", "Tên ngôn ngữ không dùng mạo từ: English (không có the).", "the"],
  ],
  // 57 · Subject vs object questions
  [
    ["_____ called you about “{w}”? — Anna did.", "who", "", "Anna did", "Hỏi chủ ngữ: Who + động từ, không thêm did.", "who did"],
    ["Who _____ you call about “{w}” yesterday?", "did", "", "yesterday", "Hỏi tân ngữ ở quá khứ cần did: Who did you call?", "do"],
    ["_____ broke the window? — The boys did. Today's word: “{w}”.", "who", "", "The boys did", "Hỏi chủ ngữ: Who broke…?", "who did"],
    ["What _____ she buy for the “{w}” lesson yesterday?", "did", "", "yesterday", "Hỏi tân ngữ quá khứ: What did she buy?", "does"],
  ],
  // 58 · Present perfect continuous
  [
    ["She has been _____ (study) “{w}” for two hours.", "studying", "", "for two hours", "Has been + V-ing cho hành động kéo dài đến nay.", "study"],
    ["They have been _____ (wait) since 7 to learn “{w}”.", "waiting", "", "since 7", "Have been waiting since 7.", "wait"],
    ["How long have you been _____ (learn) words like “{w}”?", "learning", "", "How long", "How long + have been + V-ing.", "learn"],
    ["It has been _____ (rain) all day; we learn “{w}” at home.", "raining", "", "all day", "Mưa cả ngày đến giờ: has been raining.", "rains"],
  ],
  // 59 · Past perfect
  [
    ["When I arrived, the “{w}” lesson had already _____. (start)", "started", "", "had already", "Việc xảy ra trước một mốc quá khứ: had + V3.", "start"],
    ["She had never _____ (see) snow before that trip; today's word is “{w}”.", "seen", "", "had never", "Had never + V3: seen.", "saw"],
    ["They had _____ (finish) homework before dinner and then learned “{w}”.", "finished", "", "before dinner", "Hoàn thành trước bữa tối: had finished.", "finish"],
    ["He was tired because he had _____ (work) all night; today's word is “{w}”.", "worked", "", "because", "Nguyên nhân trước đó: had worked all night.", "works"],
  ],
  // 60 · Second conditional
  [
    ["If I _____ (be) rich, I would travel and use “{w}” everywhere.", "were", "was", "would travel", "Giả định trái hiện tại: If I were… would…", "am"],
    ["If she _____ (study) “{w}” harder, she would pass.", "studied", "", "would pass", "Điều kiện loại 2: If + quá khứ đơn, would + V.", "studies"],
    ["They would help you if they _____ (have) time; today's word is “{w}”.", "had", "", "would help", "Sau if của loại 2: had.", "have"],
    ["If it _____ (not rain) today, we would go out instead of learning “{w}”.", "didn't rain", "did not rain", "would go", "Phủ định loại 2: didn't rain.", "doesn't rain"],
  ],
  // 61 · Wish + past simple
  [
    ["I wish I _____ (know) the word “{w}” already.", "knew", "", "wish", "Ước trái hiện tại: wish + quá khứ đơn (knew).", "know"],
    ["She wishes she _____ (be) taller; today's word is “{w}”.", "were", "was", "wishes", "Wish + were cho giả định hiện tại.", "is"],
    ["They wish they _____ (have) more time for “{w}”.", "had", "", "wish", "Wish + had (hiện tại không có).", "have"],
    ["He wishes he _____ (can) speak English like a native; today's word is “{w}”.", "could", "", "wishes", "Wish + could thay cho can.", "can"],
  ],
  // 62 · Modals of deduction present
  [
    ["She isn't answering; she _____ be asleep. Today's word: “{w}”. (chắc hẳn)", "must", "", "chắc hẳn", "Suy luận chắc chắn đúng: must be.", "can"],
    ["He _____ be at home; the lights are off. Today's word: “{w}”. (chắc chắn không)", "can't", "cannot|can not", "lights are off", "Chắc chắn không phải: can't be.", "mustn't"],
    ["They _____ be tired after the long “{w}” lesson. (có lẽ)", "might", "may|could", "có lẽ", "Có lẽ: might be.", "must to"],
    ["You _____ be joking about “{w}”! (chắc hẳn đang đùa)", "must", "", "joking", "Chắc hẳn đang đùa: must be joking.", "can"],
  ],
  // 63 · Reported speech statements
  [
    ["She said she _____ (be) tired after the “{w}” lesson. (gốc: I am tired)", "was", "", "said", "Tường thuật lùi thì: am → was.", "is"],
    ["He said he _____ (will) help me learn “{w}”.", "would", "", "said", "Will lùi thành would khi tường thuật.", "will"],
    ["They said they _____ (have) finished “{w}” homework. (gốc: have finished)", "had", "", "said", "Have finished lùi thành had finished.", "have"],
    ["Anna said she _____ (can) speak English and use “{w}”.", "could", "", "said", "Can lùi thành could.", "can"],
  ],
  // 64 · Reported questions & commands
  [
    ["She asked where I _____ (live) and learned “{w}”. (gốc: Where do you live?)", "lived", "", "asked where", "Câu hỏi tường thuật: lùi thì và trật tự câu kể (where I lived).", "do live"],
    ["He told me _____ (not touch) his notes on “{w}”.", "not to touch", "", "told me", "Told + người + not to V.", "don't touch"],
    ["They asked if I _____ (know) the word “{w}”. (gốc: Do you know?)", "knew", "", "asked if", "Hỏi yes/no tường thuật dùng if + lùi thì: knew.", "do know"],
    ["The teacher told us _____ (study) “{w}” at home.", "to study", "", "told us", "Told + người + to V: to study.", "study"],
  ],
  // 65 · Non-defining relative clauses
  [
    ["My sister, _____ lives in Hanoi, teaches “{w}”.", "who", "", "My sister,", "Mệnh đề thêm thông tin chỉ người: who (không dùng that sau dấu phẩy).", "that"],
    ["This book, _____ I bought yesterday, explains “{w}”.", "which", "", "book,", "Thêm thông tin chỉ vật: which.", "that"],
    ["Hanoi, _____ I was born, is where I learn “{w}”.", "where", "", "Hanoi,", "Chỉ nơi chốn: where.", "which"],
    ["Mr Nam, _____ son studies “{w}”, is our teacher. (con trai của ông ấy)", "whose", "", "son", "Sở hữu trước danh từ son: whose.", "who"],
  ],
  // 66 · Passive all tenses & modals
  [
    ["The “{w}” lesson will _____ (record) tomorrow.", "be recorded", "", "will", "Bị động tương lai: will be + V3.", "record"],
    ["This problem can _____ (solve) easily; today's word is “{w}”.", "be solved", "", "can", "Bị động với modal: can be solved.", "solve"],
    ["The report has _____ (finish) already; today's word is “{w}”.", "been finished", "", "has", "Bị động hoàn thành: has been finished.", "finished"],
    ["The house is _____ (build) now; today's word is “{w}”.", "being built", "", "now", "Bị động tiếp diễn: is being built.", "build"],
  ],
  // 67 · Gerund vs infinitive meaning change
  [
    ["Remember _____ (lock) the door before the “{w}” lesson. (nhớ phải làm)", "to lock", "", "nhớ phải làm", "Nhớ phải làm (chưa làm): remember to V.", "locking"],
    ["I remember _____ (meet) her at the “{w}” class last year. (nhớ đã làm)", "meeting", "", "last year", "Nhớ đã làm trong quá khứ: remember V-ing.", "to meet"],
    ["She stopped _____ (smoke) last year; now she studies “{w}”. (bỏ hẳn)", "smoking", "", "bỏ hẳn", "Bỏ hẳn một thói quen: stop V-ing.", "to smoke"],
    ["He stopped _____ (buy) coffee on the way to “{w}” class. (dừng lại để)", "to buy", "", "dừng lại để", "Dừng lại để làm việc khác: stop to V.", "buying"],
  ],
  // 68 · be used to / get used to
  [
    ["She is used to _____ (get up) early to study “{w}”.", "getting up", "", "is used to", "Be used to + V-ing: getting up.", "get up"],
    ["I am not used to _____ (speak) English words like “{w}” yet.", "speaking", "", "not used to", "Not used to + V-ing: speaking.", "speak"],
    ["They got used to _____ (live) in Hanoi and learning “{w}”.", "living", "", "got used to", "Get used to + V-ing: living.", "live"],
    ["He is used to _____ (work) at night; today's word is “{w}”.", "working", "", "is used to", "Đã quen làm đêm: is used to working.", "work"],
  ],
  // 69 · Question tags
  [
    ["You are learning “{w}”, _____ you?", "aren't", "are not", "are learning", "Câu khẳng định are → đuôi phủ định aren't you?", "are"],
    ["She doesn't like coffee, _____ she? Today's word: “{w}”.", "does", "", "doesn't like", "Câu phủ định doesn't → đuôi khẳng định does she?", "doesn't"],
    ["They finished the “{w}” lesson, _____ they?", "didn't", "did not", "finished", "Quá khứ đơn finished → đuôi didn't they?", "don't"],
    ["He can swim, _____ he? Today's word: “{w}”.", "can't", "cannot|can not", "can swim", "Can khẳng định → đuôi can't he?", "can"],
  ],
  // 70 · Linkers although/however/despite
  [
    ["_____ it rained, we went to the “{w}” class. (Mặc dù)", "although", "though|even though", "it rained", "Although + mệnh đề (it rained).", "despite"],
    ["It rained; _____, we went to the “{w}” class. (Tuy nhiên)", "however", "", "Tuy nhiên", "Tuy nhiên đứng đầu mệnh đề mới: however.", "although"],
    ["_____ the rain, we went to the “{w}” class. (Mặc dù + danh từ)", "despite", "in spite of", "the rain", "Despite + danh từ (the rain), không có mệnh đề.", "although"],
    ["She studied hard for “{w}”; _____, she failed. (Tuy nhiên)", "however", "", "Tuy nhiên", "Tương phản giữa hai mệnh đề độc lập: however.", "despite"],
  ],
  // 71 · Future continuous & perfect
  [
    ["At 8 tonight, I will be _____ (study) “{w}”.", "studying", "", "At 8 tonight", "Tại thời điểm tương lai đang làm: will be studying.", "study"],
    ["By 2027, she will have _____ (learn) 3,600 words including “{w}”.", "learned", "learnt", "By 2027", "Hoàn thành trước mốc tương lai: will have learned.", "learn"],
    ["This time tomorrow, they will be _____ (fly) to Hanoi; today's word is “{w}”.", "flying", "", "This time tomorrow", "Giờ này ngày mai đang bay: will be flying.", "fly"],
    ["By Friday, we will have _____ (finish) the “{w}” unit.", "finished", "", "By Friday", "Trước thứ Sáu sẽ xong: will have finished.", "finish"],
  ],
  // 72 · Causative have something done
  [
    ["She had her hair _____ (cut) before the “{w}” class.", "cut", "", "had her hair", "Nhờ người cắt tóc: have something done (V3 = cut).", "cutting"],
    ["We had our house _____ (paint) last month; today's word is “{w}”.", "painted", "", "had our house", "Nhờ sơn nhà: had our house painted.", "paint"],
    ["He is having his car _____ (repair) today; today's word is “{w}”.", "repaired", "", "having his car", "Đang nhờ sửa xe: having his car repaired.", "repairing"],
    ["I must have my phone _____ (fix) to learn “{w}” online.", "fixed", "", "have my phone", "Nhờ sửa điện thoại: have my phone fixed.", "fix"],
  ],
  // 73 · so/such ... that
  [
    ["The “{w}” lesson was so interesting _____ we forgot the time.", "that", "", "so interesting", "So + tính từ + that + kết quả.", "than"],
    ["It was such a good lesson on “{w}” _____ everyone stayed late.", "that", "", "such a good lesson", "Such + cụm danh từ + that.", "than"],
    ["She spoke so fast _____ I couldn't follow the “{w}” lesson.", "that", "", "so fast", "So + trạng từ + that.", "as"],
    ["It was such hot weather _____ we stayed home learning “{w}”.", "that", "", "such hot weather", "Such + danh từ không đếm được + that.", "than"],
  ],
  // 74 · Phrasal verbs separable
  [
    ["Please turn the light _____; we are learning “{w}”. (tắt)", "off", "", "tắt", "Tắt đèn: turn the light off (tân ngữ ở giữa).", "out"],
    ["She picked the book about “{w}” _____. (nhặt lên)", "up", "", "nhặt lên", "Nhặt lên: pick the book up.", "on"],
    ["Put your coat _____; it's cold. Today's word: “{w}”. (mặc vào)", "on", "", "mặc vào", "Mặc áo khoác: put your coat on.", "off"],
    ["He took his shoes _____ before entering the “{w}” classroom. (cởi ra)", "off", "", "cởi ra", "Cởi giày: take his shoes off.", "out"],
  ],
  // 75 · Articles advanced
  [
    ["_____ rich should help the poor; today's word is “{w}”.", "the", "", "rich", "The + tính từ chỉ một nhóm người: the rich.", "a"],
    ["She went to _____ hospital to visit her mother; today's word is “{w}”. (thăm người bệnh)", "the", "", "visit", "Đi thăm người bệnh dùng the hospital (không phải bệnh nhân).", "—"],
    ["He is in _____ prison for stealing; today's word is “{w}”. (ở tù, không mạo từ — gõ “—”)", "—", "-|nothing|no article", "ở tù", "Ở tù đúng mục đích của nơi chốn: in prison, không mạo từ.", "the"],
    ["We had _____ breakfast at 7 before learning “{w}”. (bữa sáng nói chung — gõ “—”)", "—", "-|nothing|no article", "bữa sáng", "Bữa ăn nói chung không dùng mạo từ: have breakfast.", "the"],
  ],
  // 76 · Third conditional
  [
    ["If she had studied “{w}”, she _____ (pass) the exam.", "would have passed", "", "had studied", "Điều kiện loại 3: If + had V3, would have V3.", "would pass"],
    ["If they _____ (leave) earlier, they would have caught the bus to “{w}” class.", "had left", "", "would have caught", "Mệnh đề If loại 3: had left.", "left"],
    ["He would have helped if he _____ (know) about “{w}” homework.", "had known", "", "would have helped", "If + had known cho quá khứ không thật.", "knew"],
    ["If I hadn't missed the bus, I _____ (arrive) on time for “{w}”.", "would have arrived", "", "hadn't missed", "Kết quả quá khứ không thật: would have arrived.", "would arrive"],
  ],
  // 77 · Mixed conditionals
  [
    ["If she had studied “{w}” last year, she _____ (be) fluent now.", "would be", "", "now", "Điều kiện quá khứ → kết quả hiện tại (now): would be.", "would have been"],
    ["If he were careful, he _____ (not lose) his notes on “{w}” yesterday.", "wouldn't have lost", "would not have lost", "yesterday", "Tính cách hiện tại → kết quả quá khứ: wouldn't have lost.", "wouldn't lose"],
    ["If they had saved money, they _____ (be) rich now; today's word is “{w}”.", "would be", "", "now", "Had saved (quá khứ) → would be rich now.", "would have been"],
    ["If I knew English well, I _____ (get) that job last month; today's word is “{w}”.", "would have got", "would have gotten", "last month", "Knew (hiện tại giả định) → would have got last month.", "would get"],
  ],
  // 78 · Wish + past perfect / If only
  [
    ["I wish I _____ (study) “{w}” harder last year.", "had studied", "", "last year", "Tiếc nuối quá khứ: wish + had V3.", "studied"],
    ["She wishes she _____ (not miss) the “{w}” lesson yesterday.", "hadn't missed", "had not missed", "yesterday", "Tiếc vì đã bỏ lỡ: hadn't missed.", "didn't miss"],
    ["If only they _____ (tell) me about “{w}” earlier!", "had told", "", "earlier", "If only + had V3 cho tiếc nuối quá khứ.", "told"],
    ["He wishes he _____ (buy) that book on “{w}” when it was cheap.", "had bought", "", "was cheap", "Tiếc đã không mua: had bought.", "bought"],
  ],
  // 79 · Past modals of deduction
  [
    ["She isn't here; she must _____ (forget) the “{w}” lesson.", "have forgotten", "", "must", "Suy đoán chắc chắn về quá khứ: must have forgotten.", "forgotten"],
    ["He can't _____ (see) me yesterday; I was at home learning “{w}”.", "have seen", "", "yesterday", "Chắc chắn đã không thấy: can't have seen.", "saw"],
    ["They might _____ (miss) the bus to “{w}” class. (có lẽ đã)", "have missed", "", "có lẽ đã", "Có lẽ đã lỡ xe: might have missed.", "missed"],
    ["You should _____ (study) “{w}” harder for the exam. (lẽ ra nên)", "have studied", "", "lẽ ra nên", "Lẽ ra nên học: should have studied.", "studied"],
  ],
  // 80 · Reporting passive
  [
    ["It is said _____ she knows “{w}” very well.", "that", "", "It is said", "Bị động tường thuật: It is said that…", "which"],
    ["She is said _____ (know) “{w}” very well.", "to know", "", "is said", "Be said to V: is said to know.", "knows"],
    ["The man is believed _____ (steal) the car; today's word is “{w}”.", "to have stolen", "", "is believed", "Việc đã xảy ra trước: believed to have stolen.", "steal"],
    ["It is thought _____ the “{w}” lesson will be cancelled.", "that", "", "It is thought", "It is thought that…", "which"],
  ],
  // 81 · Reporting verbs
  [
    ["She suggested _____ (study) “{w}” together.", "studying", "", "suggested", "Suggest + V-ing: suggested studying.", "to study"],
    ["He denied _____ (take) my notes on “{w}”.", "taking", "", "denied", "Deny + V-ing: denied taking.", "to take"],
    ["They accused him _____ stealing the “{w}” book.", "of", "", "accused him", "Accuse somebody of + V-ing.", "for"],
    ["She apologised _____ being late to the “{w}” lesson.", "for", "", "apologised", "Apologise for + V-ing.", "of"],
  ],
  // 82 · Relative clauses advanced
  [
    ["The book, _____ cover is red, explains “{w}”. (bìa của nó)", "whose", "", "cover", "Whose + danh từ, dùng được cho cả vật: whose cover.", "which"],
    ["She passed the exam, _____ made her parents happy; today's word is “{w}”.", "which", "", "passed the exam,", "Which chỉ cả mệnh đề trước (việc đỗ).", "that"],
    ["This is the house _____ I grew up learning words like “{w}”.", "where", "", "house", "Nơi chốn: where I grew up.", "which"],
    ["He is the man _____ I told you about; he knows “{w}”.", "who", "that|whom", "man", "Chỉ người làm tân ngữ: who/that.", "which"],
  ],
  // 83 · Inversion after negative adverbials
  [
    ["Never _____ I seen such a hard word as “{w}”.", "have", "", "Never", "Đảo ngữ: Never have I seen…", "I have"],
    ["Rarely _____ she study “{w}” at night.", "does", "", "Rarely", "Rarely + trợ động từ + chủ ngữ: Rarely does she study.", "she does"],
    ["Only then _____ I understand “{w}”.", "did", "", "Only then", "Only then did I understand.", "I did"],
    ["Not only _____ he learn “{w}”, he also teaches it.", "does", "", "Not only", "Not only does he learn…", "he does"],
  ],
  // 84 · Cleft sentences
  [
    ["It was Anna _____ taught me “{w}”.", "who", "that", "It was Anna", "Câu chẻ nhấn người: It was Anna who…", "which"],
    ["It is English _____ she studies every day; today's word is “{w}”.", "that", "", "It is English", "Câu chẻ: It is English that…", "what"],
    ["What I need _____ more time to learn “{w}”.", "is", "", "What I need", "What I need is… (động từ số ít).", "are"],
    ["It was yesterday _____ she learned “{w}”.", "that", "when", "It was yesterday", "Nhấn thời gian: It was yesterday that…", "which"],
  ],
  // 85 · would rather / it's time / as if
  [
    ["I would rather _____ (stay) home and learn “{w}”.", "stay", "", "would rather", "Would rather + V nguyên mẫu: stay.", "to stay"],
    ["It's time we _____ (go) to the “{w}” class.", "went", "", "It's time we", "It's time + chủ ngữ + quá khứ đơn: went.", "go"],
    ["He talks as if he _____ (know) everything about “{w}”.", "knew", "", "as if", "As if + quá khứ cho điều không thật: knew.", "knows"],
    ["She would rather you _____ (not smoke) here; today's word is “{w}”.", "didn't smoke", "did not smoke", "would rather you", "Would rather + người khác + quá khứ: didn't smoke.", "don't smoke"],
  ],
  // 86 · Future in the past
  [
    ["She said she _____ (visit) Hanoi the next day and practise “{w}”.", "would visit", "", "the next day", "Tương lai trong quá khứ: would visit.", "will visit"],
    ["They were about _____ (leave) when I arrived to learn “{w}”.", "to leave", "", "were about", "Be about to V: sắp sửa rời đi.", "leaving"],
    ["He was going to call me, but he _____ (forget); today's word is “{w}”.", "forgot", "", "but", "Kế hoạch không thành, việc thật ở quá khứ: forgot.", "forgets"],
    ["I knew it _____ (rain) that day; we learned “{w}” at home.", "would rain", "", "knew", "Dự đoán nhìn từ quá khứ: would rain.", "will rain"],
  ],
  // 87 · Formal linkers
  [
    ["The “{w}” lesson was hard; _____, she passed. (Tuy nhiên, trang trọng)", "nevertheless", "nonetheless|however", "Tuy nhiên", "Tuy nhiên trang trọng: nevertheless.", "although"],
    ["_____, we need more time for “{w}”; secondly, we need books. (Thứ nhất)", "firstly", "first", "secondly", "Firstly… secondly… để liệt kê trang trọng.", "at first"],
    ["She studied “{w}” hard; _____, she passed easily. (Do đó)", "therefore", "consequently|as a result", "Do đó", "Do đó: therefore.", "however"],
    ["_____ the bad weather, the “{w}” class continued. (Mặc dù, trang trọng + danh từ)", "despite", "in spite of", "the bad weather", "Despite + danh từ trong văn trang trọng.", "although"],
  ],
  // 88 · Perfect & passive infinitive/gerund
  [
    ["She seems _____ (finish) the “{w}” lesson already.", "to have finished", "", "already", "Việc đã xong trước: seems to have finished.", "finish"],
    ["The work needs _____ (do) today; today's word is “{w}”.", "doing", "to be done", "needs", "Need + V-ing mang nghĩa bị động: needs doing.", "to do"],
    ["He denied _____ (tell) about “{w}” before. (đã được báo)", "having been told", "being told", "đã được báo", "Phủ nhận đã được báo: denied having been told.", "telling"],
    ["I expect _____ (give) the results tomorrow; today's word is “{w}”. (được nhận)", "to be given", "", "được nhận", "Được nhận kết quả: expect to be given.", "give"],
  ],
  // 89 · Subjunctive & emphatic do
  [
    ["The teacher suggested that he _____ (study) “{w}” harder.", "study", "", "suggested that he", "Giả định cầu khiến: that + he + V nguyên mẫu (study, không s).", "studies"],
    ["It is important that she _____ (be) on time for “{w}” class.", "be", "", "important that she", "Giả định: that she be on time.", "is"],
    ["I _____ love learning “{w}”! (nhấn mạnh: thật sự)", "do", "", "nhấn mạnh", "Do nhấn mạnh khẳng định: I do love…", "am"],
    ["She _____ speak English well, believe me; today's word is “{w}”. (thật sự)", "does", "", "believe me", "Does nhấn mạnh với she: She does speak well.", "do"],
  ],
];

export interface GrammarFreeQuestion {
  /** Sentence with _____ blank and today's word in context. */
  prompt: string;
  /** Canonical grammar form that fills the blank. */
  answer: string;
  /** All accepted typed variants (normalised comparison). */
  accepted: string[];
  /** Cue substring in the prompt that decides the form. */
  cue: string;
  /** Why this form is correct (Vietnamese). */
  reasonVi: string;
  /** Common wrong form to warn about. */
  wrongForm: string;
  /** Today's vocabulary word shown as context (never the answer). */
  contextWord: string;
}

const CONTRACTION_VARIANTS: Record<string, string[]> = {
  "doesn't": ["does not"],
  "don't": ["do not"],
  "can't": ["cannot", "can not"],
  "won't": ["will not"],
  "isn't": ["is not"],
  "aren't": ["are not"],
  "wasn't": ["was not"],
  "weren't": ["were not"],
  "hasn't": ["has not"],
  "haven't": ["have not"],
  "hadn't": ["had not"],
  "wouldn't": ["would not"],
  "shouldn't": ["should not"],
  "mustn't": ["must not"],
  "didn't": ["did not"],
  "let's": ["let us"],
  "it's": ["it is"],
};

/** Expand an answer with contraction/expansion variants both ways. */
export function expandAccepted(answer: string, extra: string[]): string[] {
  const all = new Set<string>();
  for (const candidate of [answer, ...extra]) {
    const base = normalizeGrammarAnswer(candidate);
    if (!base) continue;
    all.add(base);
    for (const [short, longs] of Object.entries(CONTRACTION_VARIANTS)) {
      if (base === short || base.startsWith(`${short} `)) {
        for (const long of longs) all.add(base.replace(short, long));
      }
      for (const long of longs) {
        if (base === long || base.startsWith(`${long} `)) {
          all.add(base.replace(long, short));
        }
      }
    }
  }
  return Array.from(all);
}

/**
 * Generate the tự luận question for one monster: pattern cycles by seed
 * (question index + attempt), so subjects/time markers/answers vary
 * across the 10 questions and retries get a different pattern.
 */
export function grammarFreeQuestion(
  lesson: GrammarLesson,
  contextWord: string,
  seed: number,
): GrammarFreeQuestion {
  const patterns = GRAMMAR_PATTERNS[lesson.index] ?? GRAMMAR_PATTERNS[0]!;
  const pattern = patterns[Math.abs(seed) % patterns.length] ?? patterns[0]!;
  const [prompt, answer, accepted, cue, reasonVi, wrongForm] = pattern;
  return {
    prompt: prompt.replaceAll("{w}", contextWord),
    answer,
    accepted: expandAccepted(
      answer,
      accepted.split("|").map((a) => a.trim()).filter(Boolean),
    ),
    cue,
    reasonVi,
    wrongForm,
    contextWord,
  };
}

/** Grade a typed grammar form against the accepted variants. */
export function gradeGrammarAnswer(input: string, question: GrammarFreeQuestion): boolean {
  const typed = normalizeGrammarAnswer(input);
  if (!typed) return false;
  // Zero-article answers accept a dash in any form.
  if (question.answer === "—" && ["—", "-", "–", "nothing", "no article", "zero article"].includes(typed)) {
    return true;
  }
  return question.accepted.includes(typed);
}

/**
 * Grammar boss HP3: error correction. The lesson's authored mistake
 * sentence is shown; the learner types the corrected grammar form
 * (the token span that differs from the correct sentence), graded
 * against accepted variants. Today's word stays as context.
 */
export function grammarFixQuestion(
  lesson: GrammarLesson,
  contextWord: string,
): GrammarFreeQuestion & { wrongSentence: string } {
  const wrongTokens = lesson.mistake.wrong.replace(/[.!?]+$/, "").split(/\s+/);
  const rightTokens = lesson.mistake.right.replace(/[.!?]+$/, "").split(/\s+/);
  let start = 0;
  while (
    start < wrongTokens.length &&
    start < rightTokens.length &&
    wrongTokens[start]?.toLowerCase() === rightTokens[start]?.toLowerCase()
  ) start++;
  let endWrong = wrongTokens.length - 1;
  let endRight = rightTokens.length - 1;
  while (
    endWrong >= start &&
    endRight >= start &&
    wrongTokens[endWrong]?.toLowerCase() === rightTokens[endRight]?.toLowerCase()
  ) {
    endWrong--;
    endRight--;
  }
  const answerTokens = rightTokens.slice(start, endRight + 1);
  // Deletion-type mistakes (extra word: "I will to call…"): the correct
  // form is nothing at all — the learner types "—" to delete it.
  const answer = answerTokens.join(" ") || "—";
  const promptTokens = [
    ...rightTokens.slice(0, start),
    "_____",
    ...rightTokens.slice(endRight + 1),
  ];
  return {
    prompt: `${promptTokens.join(" ")}.`,
    wrongSentence: lesson.mistake.wrong,
    answer,
    accepted: expandAccepted(answer, []),
    cue: lesson.mistake.noteVi,
    reasonVi: `${lesson.mistake.noteVi} Cấu trúc đúng: ${lesson.formula}.`,
    wrongForm: wrongTokens.slice(start, endWrong + 1).join(" ") || "(thiếu mất phần này)",
    contextWord,
  };
}
