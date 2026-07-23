import WidgetKit
import SwiftUI

struct LedgerItem: Decodable, Identifiable {
    let id: String
    let name: String
    let icon: String
}

func loadLedgers() -> [LedgerItem] {
    guard let defaults = UserDefaults(suiteName: "group.com.simplebudget.app"),
          let raw = defaults.string(forKey: "widgetLedgers"),
          let data = raw.data(using: .utf8),
          let items = try? JSONDecoder().decode([LedgerItem].self, from: data) else {
        return []
    }
    return items
}

struct ExpenseEntry: TimelineEntry {
    let date: Date
    let ledgers: [LedgerItem]
}

struct ExpenseProvider: TimelineProvider {
    func placeholder(in context: Context) -> ExpenseEntry {
        ExpenseEntry(date: Date(), ledgers: [])
    }
    func getSnapshot(in context: Context, completion: @escaping (ExpenseEntry) -> Void) {
        completion(ExpenseEntry(date: Date(), ledgers: loadLedgers()))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<ExpenseEntry>) -> Void) {
        let entry = ExpenseEntry(date: Date(), ledgers: loadLedgers())
        let next = Calendar.current.date(byAdding: .hour, value: 1, to: Date())!
        completion(Timeline(entries: [entry], policy: .after(next)))
    }
}

struct LedgerRow: View {
    let item: LedgerItem
    var body: some View {
        Link(destination: URL(string: "simplebudget://add?ledger=\(item.id)")!) {
            HStack(spacing: 10) {
                ZStack {
                    Circle().fill(Color(red: 0.216, green: 0.541, blue: 0.867)).frame(width: 30, height: 30)
                    Image(systemName: "plus").font(.system(size: 16, weight: .semibold)).foregroundColor(.white)
                }
                VStack(alignment: .leading, spacing: 0) {
                    Text("지출 추가").font(.system(size: 10)).foregroundColor(.secondary)
                    Text(item.name.isEmpty ? "가계부" : item.name)
                        .font(.system(size: 14, weight: .semibold))
                        .foregroundColor(Color(red: 0.11, green: 0.169, blue: 0.227))
                        .lineLimit(1)
                }
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 10).padding(.vertical, 7)
            .background(Color(red: 0.902, green: 0.945, blue: 0.984))
            .clipShape(RoundedRectangle(cornerRadius: 12))
        }
    }
}

struct ExpenseWidgetEntryView: View {
    var entry: ExpenseEntry
    var body: some View {
        Group {
            if entry.ledgers.isEmpty {
                Link(destination: URL(string: "simplebudget://add")!) {
                    VStack(spacing: 8) {
                        Image(systemName: "plus.circle.fill").font(.system(size: 34)).foregroundColor(Color(red: 0.216, green: 0.541, blue: 0.867))
                        Text("지출 추가").font(.system(size: 14, weight: .semibold))
                    }.frame(maxWidth: .infinity, maxHeight: .infinity)
                }
            } else {
                VStack(spacing: 6) {
                    ForEach(entry.ledgers.prefix(3)) { LedgerRow(item: $0) }
                }
            }
        }
        .containerBackground(.white, for: .widget)
    }
}

struct ExpenseWidget: Widget {
    let kind: String = "ExpenseWidget"
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: ExpenseProvider()) { entry in
            ExpenseWidgetEntryView(entry: entry)
        }
        .configurationDisplayName("지출 추가")
        .description("장부를 골라 바로 지출을 기록해요.")
        .supportedFamilies([.systemMedium])
    }
}
