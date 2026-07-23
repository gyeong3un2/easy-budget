//
//  ExpenseWidgetBundle.swift
//  ExpenseWidget
//
//  Created by 박경은 on 7/23/26.
//

import WidgetKit
import SwiftUI

@main
struct ExpenseWidgetBundle: WidgetBundle {
    var body: some Widget {
        ExpenseWidget()
        ExpenseWidgetControl()
        ExpenseWidgetLiveActivity()
    }
}
