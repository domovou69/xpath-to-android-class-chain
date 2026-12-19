package example

import io.appium.java_client.AppiumBy
import org.openqa.selenium.By

class Calls : Base() {
    @AndroidFindBy(xpath = "//a.List/a.Row")
    private lateinit var one: WebElement

    @AndroidFindBy(xpath = "//a.List/a.Row")
    lateinit var many: List<WebElement>

    val title = By.xpath("//a.Text[@text='Title']")
    val raw = By.xpath("""//a.Text[@text="raw"]""")
    val rawWithin = By.xpath("""//a.Text[.//a.Cell[@text="raw"]]""")
    val within = By.xpath("//a.Text[.//a.Cell[@text='x']]")

    fun row(name: String, i: Int) = driver.findElement(By.xpath("//a.List[@text='$name']/a.Row[@text='${name.trim()}']"))

    fun calls(name: String) {
        val price = driver.findElement(AppiumBy.xpath("//a.Text[@text='\$5']"))
        val toast = By.xpath("//*[@text='Saved']")
        val either = By.xpath(if (a) "//a.Row" else "//a.Cell")
        driver.findElement(By.xpath("//a.Row[@text='%s']".format(name)))
        driver.findElement(By.xpath("//a.Row[@text='x']".plus(name)))
    }
}
