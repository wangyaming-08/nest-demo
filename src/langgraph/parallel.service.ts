/* eslint-disable @typescript-eslint/no-unused-vars */
/* eslint-disable @typescript-eslint/no-unsafe-return */
/* eslint-disable @typescript-eslint/no-unsafe-member-access */
/* eslint-disable @typescript-eslint/no-unsafe-call */
/* eslint-disable @typescript-eslint/no-unsafe-assignment */
import { HumanMessage } from '@langchain/core/messages';
import {
  Annotation,
  Command,
  END,
  Send,
  START,
  StateGraph,
} from '@langchain/langgraph';
import { ChatOpenAI } from '@langchain/openai';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { config } from 'src/config';

// State：收集所有子任务结果
const ParallelState = Annotation.Root({
  task: Annotation<string>(),
  results: Annotation<{ task: string; result: string }[]>({
    reducer: (prev, curr) => [...prev, ...curr],
    default: () => [],
  }),
  finalReports: Annotation<string>(),
});

// 子任务State： 每个子任务的输入输出
const SubState = Annotation.Root({
  task: Annotation<string>(),
});

// 并行分支
@Injectable()
export class ParallelService implements OnModuleInit {
  private graph: any;
  onModuleInit() {
    const llm = new ChatOpenAI({
      model: config.langGraph.model,
      apiKey: config.langGraph.apiKey,
      configuration: { baseURL: config.langGraph.baseURL },
      temperature: 0,
    });

    // 拆分节点: 把问题拆分成几个子节点
    const splitTask = async (state: typeof ParallelState.State) => {
      console.log('🚀 ~ ParallelService ~ splitTask ~ 执行切分任务:');
      // 根据输入的任务描述，拆分成三个子任务
      const response = await llm.invoke([
        new HumanMessage(
          `把以下任务拆成 3 个独立子任务，每个子任务单独一行，不要编号：\n\n${state.task}`,
        ),
      ]);
      console.log('拆分结果：', response.content);
      const subTasks = (response.content as string)
        .split('\n')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 3);
      subTasks.forEach((t, i) => console.log(`子任务 ${i + 1}: ${t}`));
      /**
       * Send API 的作用是在当前运行时中动态生成消息事件，相当于给 LangGraph 引擎派发“任务单”。
       * 'processSubTask'：指定目标节点的名称，即告诉引擎把任务交给哪个节点执行。
       * { task }：传递给目标节点的初始状态
       * 每调用一次 new Send()，就会创建一个独立的执行实例。这些实例拥有独立的状态，互不干扰。
       */
      /**
       * Command：控制图执行流程、更新图状态的标准化对
       * goto：控制图的执行流向，告诉引擎下一步去哪里。接收的不是一个单一的节点名，而是一个由多个 Send 对象组成的数组
       */
      return new Command({
        goto: subTasks.map((task) => new Send('processSubTask', { task })),
      });
    };

    // 子任务节点， 多个实例 并行运行
    const processSubTask = async (state: typeof SubState.State) => {
      console.log('\n⚡ [processSubTask] 处理子任务：', state.task);
      const response = await llm.invoke([
        new HumanMessage(`请完成以下任务, 100字以内：\n\n${state.task}`),
      ]);
      console.log('子任务结果：', response.content);

      return { results: [{ task: state.task, result: response.content }] };
    };

    // 汇总节点， 收集所有子任务结果，生成最终报告
    const mergeResults = async (state: typeof ParallelState.State) => {
      console.log('汇总子任务结果：', state.results.length);
      const text = state.results
        .map((r, i) => `子任务 ${i + 1}：${r.task}\n结果：${r.result}`)
        .join('\n\n');

      const response = await llm.invoke([
        new HumanMessage(
          `根据以下子任务结果，生成 200 字综合报告：\n\n${text}`,
        ),
      ]);
      console.log(
        '🚀 ~ ParallelService ~ mergeResults ~ response:',
        response.content,
      );
      return { finalReports: response.content as string };
    };

    this.graph = new StateGraph(ParallelState)
      /**
       * 1、流程启动，进入任务拆分节点
       * 将一个大任务拆成多个子任务，并将这些子任务列表写进State
       * params：(节点名称, 节点执行逻辑, 节点元数据)
       * 节点元数据: 附加在节点上的配置元数据（Metadata）。在这个特定的代码片段中，ends 显式声明了该节点执行完毕后，下游可能指向的节点集合
       */

      .addNode('splitTask', splitTask, {
        ends: ['processSubTask'],
      })
      //2、拆分完成后，LangGraph 会根据拆分出的子任务数量，同时（并行）启动多个 processSubTask 节点实例。每个实例独立处理一个子任务，互不干扰
      .addNode('processSubTask', processSubTask, { ends: ['mergeResults'] })
      //3、当所有并行运行的 processSubTask 实例都执行完毕后，流程才会继续，进入结果汇总节点。
      .addNode('mergeResults', mergeResults)
      .addEdge(START, 'splitTask')
      .addEdge('processSubTask', 'mergeResults')
      //4、汇总节点将所有并行节点产出的结果合并，完成整个工作流。
      .addEdge('mergeResults', END)
      .compile();
  }
  async parallelChat(task: string) {
    const t0 = Date.now();
    const result = await this.graph.invoke({ task });
    return {
      subTasks: result.results.map((r: any) => r.task),
      results: result.results,
      finalReport: result.finalReports,
      totalTime: `${Date.now() - t0}ms`,
    };
  }
}
