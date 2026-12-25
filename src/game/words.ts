// Vocabulary dataset. Target architecture: 3,600 words = 2,520 general
// A1–B2 + 1,080 IT/workplace, learned 10/day (7 general + 3 IT).
// This first packaged set is 15 days (150 words); append more days in the
// same tuple shape to grow toward 3,600 without touching game logic.
// Tuple: [word, ipa, partOfSpeech, meaningVi, exampleEn, exampleVi,
//         collocation, mnemonicVi, category]
export type WordCategory = "general" | "it";

export interface WordEntry {
  word: string;
  ipa: string;
  pos: string;
  meaning: string;
  example: string;
  exampleVi: string;
  collocation: string;
  mnemonic: string;
  category: WordCategory;
  day: number; // 1-indexed learning day
  level: string;
}

type Tuple = [string, string, string, string, string, string, string, string, WordCategory];

const DAYS: Tuple[][] = [
  // Day 1
  [
    ["journey", "/ˈdʒɜːrni/", "noun", "hành trình, chuyến đi dài", "Learning English is a long journey.", "Học tiếng Anh là một hành trình dài.", "a long journey", "Nghe như “giơ-ni”: giơ tay bắt đầu chuyến đi.", "general"],
    ["brave", "/breɪv/", "adjective", "dũng cảm, gan dạ", "Be brave and speak English every day.", "Hãy dũng cảm nói tiếng Anh mỗi ngày.", "be brave", "Brave — “bờ-rây” không sợ sóng.", "general"],
    ["deploy", "/dɪˈplɔɪ/", "verb", "triển khai (phần mềm) lên môi trường thật", "We deploy the new version on Friday.", "Chúng tôi triển khai phiên bản mới vào thứ Sáu.", "deploy to production", "Deploy = “đi ploy” đưa code ra trận.", "it"],
    ["improve", "/ɪmˈpruːv/", "verb", "cải thiện, nâng cao", "Practice helps you improve quickly.", "Luyện tập giúp bạn cải thiện nhanh.", "improve skills", "Im-prove: chứng minh mình tốt hơn.", "general"],
    ["habit", "/ˈhæbɪt/", "noun", "thói quen", "Reading is a good habit.", "Đọc sách là một thói quen tốt.", "a good habit", "Habit — “hà-bit” làm mỗi ngày một bit.", "general"],
    ["server", "/ˈsɜːrvər/", "noun", "máy chủ", "The server is down for maintenance.", "Máy chủ đang dừng để bảo trì.", "server error", "Server phục vụ (serve) mọi request.", "it"],
    ["decide", "/dɪˈsaɪd/", "verb", "quyết định", "We need to decide today.", "Chúng ta cần quyết định hôm nay.", "decide to do something", "De-cide: cắt bỏ các lựa chọn khác.", "general"],
    ["borrow", "/ˈbɒroʊ/", "verb", "mượn", "Can I borrow your charger?", "Tôi mượn sạc của bạn được không?", "borrow from someone", "Borrow — mượn rồi phải trả, đừng “bỏ-rô”.", "general"],
    ["feature", "/ˈfiːtʃər/", "noun", "tính năng", "This feature saves users a lot of time.", "Tính năng này tiết kiệm nhiều thời gian cho người dùng.", "new feature", "Feature là điểm nổi bật của sản phẩm.", "it"],
    ["promise", "/ˈprɒmɪs/", "verb", "hứa, cam kết", "I promise to finish it tomorrow.", "Tôi hứa sẽ xong vào ngày mai.", "keep a promise", "Promise — nói là phải giữ lời.", "general"],
  ],
  // Day 2
  [
    ["achieve", "/əˈtʃiːv/", "verb", "đạt được (mục tiêu)", "You can achieve your goal step by step.", "Bạn có thể đạt mục tiêu từng bước một.", "achieve a goal", "A-chieve nghe như “à, chi-vê” về đích.", "general"],
    ["consider", "/kənˈsɪdər/", "verb", "cân nhắc, xem xét", "Please consider my suggestion.", "Hãy cân nhắc đề xuất của tôi.", "consider doing something", "Consider = ngồi nghĩ kỹ trước khi quyết.", "general"],
    ["database", "/ˈdeɪtəbeɪs/", "noun", "cơ sở dữ liệu", "User data is stored in the database.", "Dữ liệu người dùng được lưu trong cơ sở dữ liệu.", "database query", "Data + base: kho chứa dữ liệu.", "it"],
    ["require", "/rɪˈkwaɪər/", "verb", "yêu cầu, đòi hỏi", "This job requires good English.", "Công việc này yêu cầu tiếng Anh tốt.", "require attention", "Require mạnh hơn need: bắt buộc phải có.", "general"],
    ["support", "/səˈpɔːrt/", "verb", "hỗ trợ, ủng hộ", "Our team supports customers 24/7.", "Đội của chúng tôi hỗ trợ khách hàng 24/7.", "support team", "Support = chống đỡ phía sau.", "general"],
    ["bug", "/bʌɡ/", "noun", "lỗi phần mềm", "We found a bug in the login page.", "Chúng tôi tìm thấy một lỗi ở trang đăng nhập.", "fix a bug", "Bug là con bọ chui vào code.", "it"],
    ["available", "/əˈveɪləbl/", "adjective", "có sẵn, rảnh", "Are you available tomorrow morning?", "Sáng mai bạn có rảnh không?", "available for work", "Available = sẵn sàng dùng ngay.", "general"],
    ["increase", "/ɪnˈkriːs/", "verb", "tăng lên", "Sales increased by 20% this month.", "Doanh số tăng 20% tháng này.", "increase by 20%", "In-crease: đi lên như thang máy.", "general"],
    ["update", "/ʌpˈdeɪt/", "verb", "cập nhật", "Please update the app to the latest version.", "Hãy cập nhật ứng dụng lên phiên bản mới nhất.", "update the app", "Up + date: đưa lên ngày mới nhất.", "it"],
    ["describe", "/dɪˈskraɪb/", "verb", "mô tả", "Can you describe the problem?", "Bạn mô tả vấn đề được không?", "describe in detail", "Describe = vẽ bằng lời.", "general"],
  ],
  // Day 3
  [
    ["suggest", "/səˈdʒest/", "verb", "đề xuất, gợi ý", "I suggest we start with a small test.", "Tôi đề xuất bắt đầu bằng một bài kiểm tra nhỏ.", "suggest doing something", "Suggest nhẹ nhàng hơn tell.", "general"],
    ["instead", "/ɪnˈsted/", "adverb", "thay vào đó", "Let's walk instead of taking a taxi.", "Hãy đi bộ thay vì đi taxi.", "instead of", "Instead = đổi lựa chọn này lấy lựa chọn kia.", "general"],
    ["cache", "/kæʃ/", "noun", "bộ nhớ đệm", "Clear the cache and reload the page.", "Xóa bộ nhớ đệm rồi tải lại trang.", "clear cache", "Cache đọc như “cash”: tiền mặt để sẵn.", "it"],
    ["environment", "/ɪnˈvaɪrənmənt/", "noun", "môi trường", "We test on a staging environment first.", "Chúng tôi kiểm tra trên môi trường staging trước.", "work environment", "Environment bao quanh mọi thứ.", "general"],
    ["experience", "/ɪkˈspɪəriəns/", "noun", "kinh nghiệm, trải nghiệm", "He has six years of experience.", "Anh ấy có sáu năm kinh nghiệm.", "work experience", "Experience = những gì đã trải qua.", "general"],
    ["interface", "/ˈɪntərfeɪs/", "noun", "giao diện", "The new interface is easier to use.", "Giao diện mới dễ dùng hơn.", "user interface", "Inter + face: mặt tiếp xúc với người dùng.", "it"],
    ["produce", "/prəˈduːs/", "verb", "sản xuất, tạo ra", "This factory produces phones.", "Nhà máy này sản xuất điện thoại.", "produce results", "Produce = làm ra sản phẩm.", "general"],
    ["reduce", "/rɪˈduːs/", "verb", "giảm bớt", "We need to reduce costs.", "Chúng ta cần giảm chi phí.", "reduce costs", "Re-duce: kéo xuống thấp hơn.", "general"],
    ["version", "/ˈvɜːrʒn/", "noun", "phiên bản", "This is the latest version of the app.", "Đây là phiên bản mới nhất của ứng dụng.", "latest version", "Version 2.0 là bản mới hơn 1.0.", "it"],
    ["notice", "/ˈnoʊtɪs/", "verb", "nhận thấy, để ý", "Did you notice the change?", "Bạn có nhận thấy thay đổi không?", "notice a difference", "Notice = mắt bắt được điều khác lạ.", "general"],
  ],
  // Day 4
  [
    ["compare", "/kəmˈpeər/", "verb", "so sánh", "Compare the two prices before buying.", "So sánh hai mức giá trước khi mua.", "compare with", "Compare đặt hai thứ cạnh nhau.", "general"],
    ["contain", "/kənˈteɪn/", "verb", "chứa đựng", "This box contains old books.", "Hộp này chứa sách cũ.", "contain information", "Con-tain: giữ bên trong.", "general"],
    ["request", "/rɪˈkwest/", "noun", "yêu cầu, lời đề nghị", "The server received your request.", "Máy chủ đã nhận yêu cầu của bạn.", "send a request", "Request lịch sự hơn ask.", "it"],
    ["depend", "/dɪˈpend/", "verb", "phụ thuộc vào", "It depends on the weather.", "Điều đó phụ thuộc vào thời tiết.", "depend on", "Depend on: treo vào cái gì đó.", "general"],
    ["recent", "/ˈriːsnt/", "adjective", "gần đây", "In recent days, traffic has grown.", "Những ngày gần đây, lưu lượng tăng lên.", "recent news", "Recent = mới xảy ra.", "general"],
    ["component", "/kəmˈpoʊnənt/", "noun", "thành phần, linh kiện (UI component)", "Each component should do one job well.", "Mỗi component nên làm tốt một việc.", "React component", "Component là một mảnh ghép của hệ thống.", "it"],
    ["purpose", "/ˈpɜːrpəs/", "noun", "mục đích", "What is the purpose of this meeting?", "Mục đích của cuộc họp này là gì?", "for the purpose of", "Purpose trả lời câu hỏi “để làm gì”.", "general"],
    ["allow", "/əˈlaʊ/", "verb", "cho phép", "The app allows users to pay online.", "Ứng dụng cho phép người dùng thanh toán trực tuyến.", "allow someone to do", "Allow = mở cửa cho phép.", "general"],
    ["layout", "/ˈleɪaʊt/", "noun", "bố cục trang", "The mobile layout uses one column.", "Bố cục mobile dùng một cột.", "page layout", "Lay + out: bày ra trên mặt phẳng.", "it"],
    ["effort", "/ˈefərt/", "noun", "nỗ lực, công sức", "Learning a language takes effort.", "Học một ngôn ngữ cần nỗ lực.", "make an effort", "Effort là mồ hôi bỏ ra.", "general"],
  ],
  // Day 5
  [
    ["confident", "/ˈkɒnfɪdənt/", "adjective", "tự tin", "She feels confident about the interview.", "Cô ấy tự tin về buổi phỏng vấn.", "feel confident", "Confident = tin vào chính mình.", "general"],
    ["patient", "/ˈpeɪʃnt/", "adjective", "kiên nhẫn", "Be patient, results take time.", "Hãy kiên nhẫn, kết quả cần thời gian.", "be patient with", "Patient cũng là bệnh nhân: phải chờ.", "general"],
    ["function", "/ˈfʌŋkʃn/", "noun", "hàm (lập trình); chức năng", "This function returns the total price.", "Hàm này trả về tổng giá.", "call a function", "Function nhận đầu vào, trả đầu ra.", "it"],
    ["discover", "/dɪˈskʌvər/", "verb", "khám phá, phát hiện", "We discovered a faster way.", "Chúng tôi phát hiện một cách nhanh hơn.", "discover a problem", "Dis-cover: bỏ lớp che phủ.", "general"],
    ["prepare", "/prɪˈpeər/", "verb", "chuẩn bị", "Prepare your questions before the meeting.", "Chuẩn bị câu hỏi trước cuộc họp.", "prepare for", "Prepare trước thì không bị động.", "general"],
    ["variable", "/ˈveəriəbl/", "noun", "biến số", "Name your variable clearly.", "Đặt tên biến cho rõ ràng.", "declare a variable", "Variable là cái hộp chứa giá trị thay đổi.", "it"],
    ["opinion", "/əˈpɪnjən/", "noun", "ý kiến, quan điểm", "In my opinion, this design is better.", "Theo ý kiến của tôi, thiết kế này tốt hơn.", "in my opinion", "Opinion là góc nhìn riêng.", "general"],
    ["advantage", "/ədˈvæntɪdʒ/", "noun", "lợi thế, ưu điểm", "Working remotely has many advantages.", "Làm việc từ xa có nhiều lợi thế.", "take advantage of", "Advantage = điểm hơn người khác.", "general"],
    ["error", "/ˈerər/", "noun", "lỗi, sai sót", "An error occurred while saving.", "Đã xảy ra lỗi khi lưu.", "error message", "Error hiện lên khi có gì đó sai.", "it"],
    ["result", "/rɪˈzʌlt/", "noun", "kết quả", "The result was better than expected.", "Kết quả tốt hơn mong đợi.", "as a result", "Result là điều thu được cuối cùng.", "general"],
  ],
  // Day 6
  [
    ["society", "/səˈsaɪəti/", "noun", "xã hội", "Technology changes society quickly.", "Công nghệ thay đổi xã hội nhanh chóng.", "modern society", "Society là cộng đồng lớn.", "general"],
    ["culture", "/ˈkʌltʃər/", "noun", "văn hóa", "Every company has its own culture.", "Mỗi công ty có văn hóa riêng.", "company culture", "Culture là cách mọi người sống và làm việc.", "general"],
    ["release", "/rɪˈliːs/", "verb", "phát hành, tung ra", "We release a new version every two weeks.", "Chúng tôi phát hành phiên bản mới mỗi hai tuần.", "release notes", "Release = thả sản phẩm ra thị trường.", "it"],
    ["opportunity", "/ˌɒpərˈtuːnəti/", "noun", "cơ hội", "This is a great opportunity to learn.", "Đây là cơ hội tuyệt vời để học.", "take the opportunity", "Opportunity gõ cửa không hai lần.", "general"],
    ["challenge", "/ˈtʃælɪndʒ/", "noun", "thử thách", "Fixing this bug is a real challenge.", "Sửa lỗi này là một thử thách thật sự.", "face a challenge", "Challenge là việc khó nhưng đáng làm.", "general"],
    ["testing", "/ˈtestɪŋ/", "noun", "kiểm thử", "Testing helps us find bugs early.", "Kiểm thử giúp tìm lỗi sớm.", "unit testing", "Testing = thử trước khi khách dùng.", "it"],
    ["solution", "/səˈluːʃn/", "noun", "giải pháp", "We need a simple solution.", "Chúng ta cần một giải pháp đơn giản.", "find a solution", "Solution gỡ nút thắt của vấn đề.", "general"],
    ["benefit", "/ˈbenɪfɪt/", "noun", "lợi ích", "Exercise has many health benefits.", "Tập thể dục có nhiều lợi ích sức khỏe.", "health benefits", "Benefit là cái được nhận lại.", "general"],
    ["design", "/dɪˈzaɪn/", "noun", "thiết kế", "Good design makes things easy.", "Thiết kế tốt làm mọi thứ dễ dàng.", "web design", "Design là cách sắp xếp có chủ đích.", "it"],
    ["involve", "/ɪnˈvɒlv/", "verb", "liên quan, bao gồm", "The project involves three teams.", "Dự án liên quan đến ba đội.", "involve doing something", "Involve = kéo nhiều bên vào cùng việc.", "general"],
  ],
  // Day 7
  [
    ["communicate", "/kəˈmjuːnɪkeɪt/", "verb", "giao tiếp, truyền đạt", "Good teams communicate clearly.", "Đội tốt giao tiếp rõ ràng.", "communicate with", "Communicate là đưa thông tin qua lại.", "general"],
    ["manage", "/ˈmænɪdʒ/", "verb", "quản lý, xoay xở", "How do you manage your time?", "Bạn quản lý thời gian thế nào?", "manage a team", "Manage = cầm lái công việc.", "general"],
    ["security", "/sɪˈkjʊərəti/", "noun", "bảo mật, an ninh", "Security is our top priority.", "Bảo mật là ưu tiên hàng đầu.", "security check", "Security giữ hệ thống an toàn.", "it"],
    ["schedule", "/ˈskedʒuːl/", "noun", "lịch trình", "My schedule is full this week.", "Lịch của tôi kín tuần này.", "busy schedule", "Schedule là bảng giờ đã hẹn.", "general"],
    ["deadline", "/ˈdedlaɪn/", "noun", "hạn chót", "The deadline is next Monday.", "Hạn chót là thứ Hai tuần sau.", "meet a deadline", "Deadline: qua vạch là trễ.", "general"],
    ["password", "/ˈpɑːswɜːrd/", "noun", "mật khẩu", "Never share your password.", "Đừng bao giờ chia sẻ mật khẩu.", "strong password", "Pass + word: từ khóa để đi qua.", "it"],
    ["attend", "/əˈtend/", "verb", "tham dự", "Will you attend the meeting?", "Bạn sẽ tham dự cuộc họp chứ?", "attend a meeting", "Attend là có mặt tại sự kiện.", "general"],
    ["discuss", "/dɪˈskʌs/", "verb", "thảo luận", "Let's discuss the plan tomorrow.", "Hãy thảo luận kế hoạch vào ngày mai.", "discuss a problem", "Discuss là bàn qua bàn lại.", "general"],
    ["network", "/ˈnetwɜːrk/", "noun", "mạng lưới, mạng máy tính", "The network is slow today.", "Mạng hôm nay chậm.", "social network", "Net + work: lưới kết nối.", "it"],
    ["report", "/rɪˈpɔːrt/", "noun", "báo cáo", "Please send me the weekly report.", "Hãy gửi tôi báo cáo tuần.", "weekly report", "Report kể lại những gì đã xảy ra.", "general"],
  ],
  // Day 8
  [
    ["purchase", "/ˈpɜːrtʃəs/", "verb", "mua (trang trọng)", "You can purchase tickets online.", "Bạn có thể mua vé trực tuyến.", "purchase online", "Purchase là buy trong văn viết.", "general"],
    ["quality", "/ˈkwɒləti/", "noun", "chất lượng", "Quality matters more than quantity.", "Chất lượng quan trọng hơn số lượng.", "high quality", "Quality trả lời “tốt đến đâu”.", "general"],
    ["browser", "/ˈbraʊzər/", "noun", "trình duyệt", "This site works on every browser.", "Trang này chạy trên mọi trình duyệt.", "web browser", "Browser là cửa sổ vào web.", "it"],
    ["customer", "/ˈkʌstəmər/", "noun", "khách hàng", "The customer is always right.", "Khách hàng luôn đúng.", "customer service", "Customer là người trả tiền cho sản phẩm.", "general"],
    ["deliver", "/dɪˈlɪvər/", "verb", "giao hàng, bàn giao", "We deliver within two days.", "Chúng tôi giao hàng trong hai ngày.", "deliver on time", "Deliver là đưa đến tận tay.", "general"],
    ["storage", "/ˈstɔːrɪdʒ/", "noun", "dung lượng lưu trữ", "Your phone storage is almost full.", "Bộ nhớ điện thoại gần đầy.", "cloud storage", "Storage là kho chứa file.", "it"],
    ["receive", "/rɪˈsiːv/", "verb", "nhận được", "I received your email yesterday.", "Tôi nhận được email của bạn hôm qua.", "receive a message", "Receive ngược với send.", "general"],
    ["payment", "/ˈpeɪmənt/", "noun", "thanh toán, khoản trả", "Payment can be made by card.", "Thanh toán có thể bằng thẻ.", "online payment", "Pay + ment: việc trả tiền.", "general"],
    ["download", "/ˌdaʊnˈloʊd/", "verb", "tải xuống", "Download the file from the link.", "Tải file xuống từ liên kết.", "download speed", "Down + load: kéo dữ liệu xuống máy.", "it"],
    ["service", "/ˈsɜːrvɪs/", "noun", "dịch vụ", "Their service is fast and friendly.", "Dịch vụ của họ nhanh và thân thiện.", "customer service", "Service là việc phục vụ người khác.", "general"],
  ],
  // Day 9
  [
    ["research", "/rɪˈsɜːrtʃ/", "noun", "nghiên cứu", "Research shows sleep improves memory.", "Nghiên cứu cho thấy ngủ cải thiện trí nhớ.", "do research", "Re-search: tìm đi tìm lại cho kỹ.", "general"],
    ["analyze", "/ˈænəlaɪz/", "verb", "phân tích", "We analyze user behavior every week.", "Chúng tôi phân tích hành vi người dùng mỗi tuần.", "analyze data", "Analyze là mổ xẻ để hiểu.", "general"],
    ["algorithm", "/ˈælɡərɪðəm/", "noun", "thuật toán", "The algorithm ranks search results.", "Thuật toán xếp hạng kết quả tìm kiếm.", "search algorithm", "Algorithm là công thức từng bước.", "it"],
    ["evidence", "/ˈevɪdəns/", "noun", "bằng chứng", "There is no evidence for that claim.", "Không có bằng chứng cho khẳng định đó.", "strong evidence", "Evidence là thứ chứng minh sự thật.", "general"],
    ["method", "/ˈmeθəd/", "noun", "phương pháp", "This method works well for beginners.", "Phương pháp này hiệu quả với người mới.", "teaching method", "Method là cách làm có hệ thống.", "general"],
    ["data", "/ˈdeɪtə/", "noun", "dữ liệu", "Data helps us make better decisions.", "Dữ liệu giúp ra quyết định tốt hơn.", "big data", "Data là số liệu thô chưa xử lý.", "it"],
    ["theory", "/ˈθɪəri/", "noun", "lý thuyết", "In theory, it should work.", "Về lý thuyết, nó phải chạy được.", "in theory", "Theory đối lập với practice.", "general"],
    ["conclusion", "/kənˈkluːʒn/", "noun", "kết luận", "We reached the same conclusion.", "Chúng tôi đi đến cùng kết luận.", "draw a conclusion", "Conclusion là điểm chốt cuối bài.", "general"],
    ["process", "/ˈprɒses/", "noun", "quy trình, tiến trình", "The hiring process takes two weeks.", "Quy trình tuyển dụng mất hai tuần.", "development process", "Process là chuỗi bước nối tiếp.", "it"],
    ["argue", "/ˈɑːrɡjuː/", "verb", "tranh luận, lập luận", "They argue about the best approach.", "Họ tranh luận về cách tiếp cận tốt nhất.", "argue with someone", "Argue là đưa lý lẽ bảo vệ quan điểm.", "general"],
  ],
  // Day 10
  [
    ["responsibility", "/rɪˌspɒnsəˈbɪləti/", "noun", "trách nhiệm", "It is my responsibility to fix this.", "Sửa việc này là trách nhiệm của tôi.", "take responsibility", "Responsibility là phần việc mình phải gánh.", "general"],
    ["organize", "/ˈɔːrɡənaɪz/", "verb", "tổ chức, sắp xếp", "Organize your files by project.", "Sắp xếp file theo dự án.", "organize a meeting", "Organize đưa mọi thứ vào trật tự.", "general"],
    ["sprint", "/sprɪnt/", "noun", "chu kỳ làm việc ngắn (Agile)", "This sprint ends on Friday.", "Sprint này kết thúc vào thứ Sáu.", "two-week sprint", "Sprint là chạy nước rút theo đợt.", "it"],
    ["priority", "/praɪˈɒrəti/", "noun", "ưu tiên", "Fixing login is our top priority.", "Sửa đăng nhập là ưu tiên hàng đầu.", "top priority", "Priority là việc làm trước tiên.", "general"],
    ["progress", "/ˈprəʊɡres/", "noun", "tiến bộ, tiến triển", "You are making great progress.", "Bạn đang tiến bộ rất tốt.", "make progress", "Progress là đi về phía trước.", "general"],
    ["ticket", "/ˈtɪkɪt/", "noun", "phiếu việc, yêu cầu hỗ trợ", "Create a ticket for this bug.", "Tạo một ticket cho lỗi này.", "support ticket", "Ticket là thẻ ghi việc cần làm.", "it"],
    ["complete", "/kəmˈpliːt/", "verb", "hoàn thành", "Complete the form and press submit.", "Hoàn thành biểu mẫu rồi nhấn gửi.", "complete a task", "Complete là làm đến 100%.", "general"],
    ["review", "/rɪˈvjuː/", "verb", "xem xét lại, đánh giá", "Please review my code.", "Hãy review code của tôi.", "code review", "Re-view: nhìn lại lần nữa.", "general"],
    ["branch", "/brɑːntʃ/", "noun", "nhánh (Git)", "Create a new branch for this feature.", "Tạo nhánh mới cho tính năng này.", "feature branch", "Branch như cành cây tách khỏi thân.", "it"],
    ["approve", "/əˈpruːv/", "verb", "phê duyệt, chấp thuận", "The manager approved the budget.", "Quản lý đã phê duyệt ngân sách.", "approve a request", "Approve là gật đầu đồng ý chính thức.", "general"],
  ],
  // Day 11
  [
    ["health", "/helθ/", "noun", "sức khỏe", "Good sleep is important for health.", "Ngủ ngon quan trọng cho sức khỏe.", "health care", "Health là vốn quý nhất.", "general"],
    ["exercise", "/ˈeksərsaɪz/", "noun", "bài tập, vận động", "Daily exercise keeps you strong.", "Vận động hằng ngày giúp khỏe mạnh.", "do exercise", "Exercise là tập cho cơ thể.", "general"],
    ["production", "/prəˈdʌkʃn/", "noun", "môi trường thật (production)", "Never test directly on production.", "Đừng bao giờ test thẳng trên production.", "in production", "Production là nơi người dùng thật đang dùng.", "it"],
    ["energy", "/ˈenərdʒi/", "noun", "năng lượng, sức lực", "Coffee gives me energy in the morning.", "Cà phê cho tôi năng lượng buổi sáng.", "save energy", "Energy là pin của cơ thể.", "general"],
    ["stress", "/stres/", "noun", "căng thẳng", "Too much stress hurts your sleep.", "Căng thẳng quá mức hại giấc ngủ.", "under stress", "Stress là áp lực đè nặng.", "general"],
    ["staging", "/ˈsteɪdʒɪŋ/", "noun", "môi trường thử nghiệm giống thật", "Check the fix on staging first.", "Kiểm tra bản sửa trên staging trước.", "staging server", "Staging là sân khấu tổng duyệt.", "it"],
    ["relax", "/rɪˈlæks/", "verb", "thư giãn", "Relax and take a deep breath.", "Thư giãn và hít thở sâu.", "relax after work", "Relax là thả lỏng mọi thứ.", "general"],
    ["recover", "/rɪˈkʌvər/", "verb", "hồi phục", "It takes time to recover from illness.", "Cần thời gian để hồi phục sau bệnh.", "recover quickly", "Re-cover: lấy lại trạng thái cũ.", "general"],
    ["monitor", "/ˈmɒnɪtər/", "verb", "giám sát, theo dõi hệ thống", "We monitor server health all day.", "Chúng tôi giám sát sức khỏe máy chủ cả ngày.", "monitor performance", "Monitor là mắt thần canh hệ thống.", "it"],
    ["diet", "/ˈdaɪət/", "noun", "chế độ ăn", "A balanced diet keeps you healthy.", "Chế độ ăn cân bằng giúp khỏe mạnh.", "balanced diet", "Diet là những gì ăn mỗi ngày.", "general"],
  ],
  // Day 12
  [
    ["travel", "/ˈtrævl/", "verb", "đi du lịch, di chuyển", "I travel to Da Nang every summer.", "Tôi đi Đà Nẵng mỗi mùa hè.", "travel abroad", "Travel là rời khỏi nơi quen thuộc.", "general"],
    ["destination", "/ˌdestɪˈneɪʃn/", "noun", "điểm đến", "Hue is a beautiful destination.", "Huế là một điểm đến đẹp.", "tourist destination", "Destination là nơi cuối hành trình.", "general"],
    ["performance", "/pərˈfɔːrməns/", "noun", "hiệu năng, hiệu suất", "We improved page performance by 40%.", "Chúng tôi cải thiện hiệu năng trang 40%.", "performance test", "Performance đo nhanh và mượt đến đâu.", "it"],
    ["luggage", "/ˈlʌɡɪdʒ/", "noun", "hành lý", "My luggage is too heavy.", "Hành lý của tôi quá nặng.", "carry luggage", "Luggage là vali mang theo.", "general"],
    ["reserve", "/rɪˈzɜːrv/", "verb", "đặt trước, giữ chỗ", "Reserve a table for two, please.", "Cho tôi đặt bàn hai người.", "reserve a room", "Reserve là giữ sẵn cho mình.", "general"],
    ["optimize", "/ˈɒptɪmaɪz/", "verb", "tối ưu hóa", "Optimize images to load faster.", "Tối ưu hình ảnh để tải nhanh hơn.", "optimize performance", "Optimize là làm tốt nhất có thể.", "it"],
    ["guide", "/ɡaɪd/", "noun", "hướng dẫn viên, cẩm nang", "The guide showed us the old town.", "Hướng dẫn viên đưa chúng tôi đi phố cổ.", "tour guide", "Guide là người dẫn đường.", "general"],
    ["local", "/ˈloʊkl/", "adjective", "địa phương, bản địa", "Try the local food here.", "Hãy thử món ăn địa phương ở đây.", "local people", "Local là của vùng này.", "general"],
    ["memory", "/ˈmeməri/", "noun", "bộ nhớ (máy); trí nhớ", "This app uses too much memory.", "Ứng dụng này dùng quá nhiều bộ nhớ.", "memory leak", "Memory là nơi lưu tạm mọi thứ.", "it"],
    ["adventure", "/ədˈventʃər/", "noun", "cuộc phiêu lưu", "Every trip is a new adventure.", "Mỗi chuyến đi là một cuộc phiêu lưu mới.", "go on an adventure", "Adventure là trải nghiệm đầy bất ngờ.", "general"],
  ],
  // Day 13
  [
    ["relationship", "/rɪˈleɪʃnʃɪp/", "noun", "mối quan hệ", "Trust builds a strong relationship.", "Niềm tin xây dựng mối quan hệ bền chặt.", "build a relationship", "Relationship là sợi dây giữa hai người.", "general"],
    ["trust", "/trʌst/", "noun", "niềm tin, sự tin tưởng", "Customers trust brands that are honest.", "Khách hàng tin thương hiệu trung thực.", "earn trust", "Trust phải xây lâu, mất nhanh.", "general"],
    ["permission", "/pərˈmɪʃn/", "noun", "quyền truy cập, sự cho phép", "Only admins have delete permission.", "Chỉ quản trị viên có quyền xóa.", "ask for permission", "Permission là giấy phép vào cửa.", "it"],
    ["honest", "/ˈɒnɪst/", "adjective", "trung thực, thật thà", "Be honest about your mistakes.", "Hãy trung thực về sai lầm của mình.", "honest answer", "Honest là nói đúng sự thật.", "general"],
    ["respect", "/rɪˈspekt/", "noun", "sự tôn trọng", "Treat everyone with respect.", "Hãy đối xử tôn trọng với mọi người.", "show respect", "Respect là nhìn người khác bằng con mắt coi trọng.", "general"],
    ["access", "/ˈækses/", "noun", "quyền truy cập, lối vào", "You need access to this folder.", "Bạn cần quyền truy cập thư mục này.", "have access to", "Access là chìa khóa vào hệ thống.", "it"],
    ["encourage", "/ɪnˈkʌrɪdʒ/", "verb", "khuyến khích, động viên", "Teachers encourage students to ask questions.", "Giáo viên khuyến khích học sinh đặt câu hỏi.", "encourage someone to do", "En-courage: tiếp thêm can đảm.", "general"],
    ["apologize", "/əˈpɒlədʒaɪz/", "verb", "xin lỗi", "I apologize for the delay.", "Tôi xin lỗi vì sự chậm trễ.", "apologize for", "Apologize là nhận lỗi một cách lịch sự.", "general"],
    ["config", "/kənˈfɪɡ/", "noun", "cấu hình", "Check the config file for the port.", "Kiểm tra file cấu hình để xem cổng.", "config file", "Config là bảng cài đặt của hệ thống.", "it"],
    ["forgive", "/fərˈɡɪv/", "verb", "tha thứ", "Learn to forgive and move on.", "Hãy học cách tha thứ và bước tiếp.", "forgive someone", "For-give: cho qua lỗi lầm.", "general"],
  ],
  // Day 14
  [
    ["education", "/ˌedʒuˈkeɪʃn/", "noun", "giáo dục, học vấn", "Education opens many doors.", "Giáo dục mở ra nhiều cánh cửa.", "higher education", "Education là nền tảng tương lai.", "general"],
    ["knowledge", "/ˈnɒlɪdʒ/", "noun", "kiến thức", "Knowledge grows when you share it.", "Kiến thức lớn lên khi chia sẻ.", "share knowledge", "Knowledge là những gì bạn biết.", "general"],
    ["framework", "/ˈfreɪmwɜːrk/", "noun", "khung phát triển (framework)", "React is a popular frontend framework.", "React là framework frontend phổ biến.", "web framework", "Frame + work: bộ khung để xây ứng dụng.", "it"],
    ["skill", "/skɪl/", "noun", "kỹ năng", "Communication is an important skill.", "Giao tiếp là kỹ năng quan trọng.", "soft skills", "Skill là khả năng làm được việc.", "general"],
    ["practice", "/ˈpræktɪs/", "noun", "luyện tập, thực hành", "Practice makes perfect.", "Có công mài sắt, có ngày nên kim.", "daily practice", "Practice biến biết thành giỏi.", "general"],
    ["library", "/ˈlaɪbreri/", "noun", "thư viện (code); thư viện sách", "We use a library for charts.", "Chúng tôi dùng một thư viện cho biểu đồ.", "open-source library", "Library là kho code dùng lại.", "it"],
    ["remember", "/rɪˈmembər/", "verb", "nhớ, ghi nhớ", "Remember to save your work.", "Nhớ lưu công việc của bạn.", "remember to do", "Remember ngược với forget.", "general"],
    ["focus", "/ˈfoʊkəs/", "verb", "tập trung", "Focus on one task at a time.", "Tập trung vào một việc mỗi lúc.", "focus on", "Focus là gom mọi chú ý vào một điểm.", "general"],
    ["package", "/ˈpækɪdʒ/", "noun", "gói thư viện, kiện hàng", "Install the package with npm.", "Cài gói thư viện bằng npm.", "npm package", "Package là gói đồ đóng sẵn.", "it"],
    ["curious", "/ˈkjʊəriəs/", "adjective", "tò mò, ham học hỏi", "Curious people learn faster.", "Người tò mò học nhanh hơn.", "be curious about", "Curious luôn hỏi “tại sao”.", "general"],
  ],
  // Day 15
  [
    ["future", "/ˈfjuːtʃər/", "noun", "tương lai", "In the future, AI will help more.", "Trong tương lai, AI sẽ hỗ trợ nhiều hơn.", "in the future", "Future là những ngày chưa đến.", "general"],
    ["develop", "/dɪˈveləp/", "verb", "phát triển", "We develop apps for small businesses.", "Chúng tôi phát triển ứng dụng cho doanh nghiệp nhỏ.", "develop software", "Develop là làm lớn dần lên.", "general"],
    ["intelligence", "/ɪnˈtelɪdʒəns/", "noun", "trí tuệ, trí thông minh", "Artificial intelligence is changing work.", "Trí tuệ nhân tạo đang thay đổi công việc.", "artificial intelligence", "Intelligence là khả năng hiểu và học.", "it"],
    ["technology", "/tekˈnɒlədʒi/", "noun", "công nghệ", "Technology makes life easier.", "Công nghệ làm cuộc sống dễ hơn.", "modern technology", "Technology là công cụ của thời đại.", "general"],
    ["modern", "/ˈmɒdərn/", "adjective", "hiện đại", "This is a modern office building.", "Đây là tòa văn phòng hiện đại.", "modern life", "Modern là theo kịp thời nay.", "general"],
    ["automation", "/ˌɔːtəˈmeɪʃn/", "noun", "tự động hóa", "Automation saves hours of manual work.", "Tự động hóa tiết kiệm nhiều giờ làm tay.", "test automation", "Automation để máy làm việc lặp lại.", "it"],
    ["invention", "/ɪnˈvenʃn/", "noun", "phát minh", "The smartphone was a great invention.", "Điện thoại thông minh là phát minh vĩ đại.", "great invention", "Invention là thứ mới chưa từng có.", "general"],
    ["impact", "/ˈɪmpækt/", "noun", "tác động, ảnh hưởng", "This change has a big impact on users.", "Thay đổi này tác động lớn đến người dùng.", "have an impact on", "Impact là lực va chạm để lại dấu.", "general"],
    ["cloud", "/klaʊd/", "noun", "đám mây (điện toán đám mây)", "We store backups on the cloud.", "Chúng tôi lưu bản sao lưu trên đám mây.", "cloud computing", "Cloud là máy chủ ở xa trên mạng.", "it"],
    ["protect", "/prəˈtekt/", "verb", "bảo vệ", "Protect your account with two-factor login.", "Bảo vệ tài khoản bằng đăng nhập hai lớp.", "protect the environment", "Protect là che chắn khỏi nguy hiểm.", "general"],
  ],
];

function levelForDay(day: number): string {
  if (day <= 5) return "A1–A2";
  if (day <= 10) return "A2–B1";
  return "B1–B2";
}

export const WORDS: WordEntry[] = DAYS.flatMap((tuples, dayIdx) =>
  tuples.map(([word, ipa, pos, meaning, example, exampleVi, collocation, mnemonic, category]) => ({
    word,
    ipa,
    pos,
    meaning,
    example,
    exampleVi,
    collocation,
    mnemonic,
    category,
    day: dayIdx + 1,
    level: levelForDay(dayIdx + 1),
  })),
);

export const TOTAL_DAYS = DAYS.length;
export const TARGET_WORDS = 3600;
export const TARGET_GENERAL = 2520;
export const TARGET_IT = 1080;

export function wordsOfDay(day: number): WordEntry[] {
  return WORDS.filter((w) => w.day === day);
}

export function wordByName(name: string): WordEntry | undefined {
  return WORDS.find((w) => w.word === name);
}
